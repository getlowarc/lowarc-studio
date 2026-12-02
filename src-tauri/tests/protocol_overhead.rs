// What the per-frame protocol actually costs, which docs/pipeline.md asks for and nothing has
// measured: "at 60fps with four modules, 240 write-flush-read-parse round trips a second before
// any of the user's own work. Whether that is acceptable is measurable, not arguable."
//
// The module here does nothing at all, so its `duration_ms` IS the overhead: serialise the frame
// request, write it, flush, the module parses it, replies, and this side parses that back. A real
// module's own work sits on top of whatever this costs.
//
// Ignored by default. It is a benchmark, not a correctness test: it takes seconds and its numbers
// depend on the machine. Run it deliberately:
//     cargo test --test protocol_overhead -- --ignored --nocapture

use lowarc_studio_lib::runtime::process_module::{ProcessDescriptor, ProcessModule};
use lowarc_studio_lib::runtime::runtime_loader::LogFn;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

/// A module that replies and does nothing else. `payload` bytes of junk are published each frame,
/// to show what carrying state between modules costs on top of an empty round trip.
fn write_noop_module(dir: &std::path::Path, payload: usize, partial: bool) {
    std::fs::create_dir_all(dir).unwrap();
    std::fs::write(
        dir.join("module.js"),
        format!(
            r#"
const PAYLOAD = "x".repeat({payload});
const PARTIAL = {partial};
let sent = false;
let n = 0;
let buf = "";
process.stdin.on("data", (chunk) => {{
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {{
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    let reply = {{ ok: true }};
    if (msg.phase === "frame" && PAYLOAD.length) {{
      // Partial: the big key is published once and then left alone, because the entry persists.
      // Only the key that actually changes is sent after that.
      if (PARTIAL) {{
        reply.publish = sent ? {{ tick: n++ }} : {{ blob: PAYLOAD, tick: n++ }};
        sent = true;
      }} else {{
        reply.publish = {{ blob: PAYLOAD, tick: n++ }};
      }}
    }}
    process.stdout.write(JSON.stringify(reply) + "\n");
    if (msg.phase === "stop") process.exit(0);
  }}
}});
"#
        ),
    )
    .unwrap();
}

fn spawn(dir: &std::path::Path, id: &str, requires: Vec<String>) -> ProcessModule {
    let desc: ProcessDescriptor =
        serde_json::from_str(r#"{"command":"node","args":["module.js"],"wantsFrames":true,"timeoutMs":10000}"#).unwrap();
    let log: LogFn = Arc::new(|_, _| {});
    ProcessModule::spawn(
        dir,
        &desc,
        id.to_string(),
        id.to_string(),
        requires,
        vec![],
        log,
        Arc::new(AtomicBool::new(false)),
        Arc::new(Mutex::new(Vec::new())),
        Arc::new(AtomicBool::new(false)),
    )
    .expect("module should spawn")
}

fn stats(mut v: Vec<f64>) -> (f64, f64, f64, f64) {
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let at = |p: f64| v[((v.len() as f64 - 1.0) * p).round() as usize];
    (v[0], at(0.5), at(0.95), v[v.len() - 1])
}

/// How the modules are wired to each other, which is what decides whether the expensive inbound
/// path runs at all. The first version of this benchmark wired nothing, so every module published
/// into a `shared` map that was never fed back and never read: it measured the outbound half only,
/// and no amount of payload could move the half that actually costs.
#[derive(Clone, Copy, PartialEq)]
enum Wiring {
    /// Nobody requires anybody. The floor: one write and one read per module.
    None,
    /// m1 requires m0, m2 requires m1, and so on. One consumer per producer.
    Chain,
    /// Every module requires every earlier one, which is the shape a gathered contract makes:
    /// several providers, consumers reading all of them.
    FanIn,
}

fn measure(label: &str, module_count: usize, payload: usize, frames: usize, wiring: Wiring, partial: bool) {
    let safe: String = label.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect();
    let root = std::env::temp_dir().join(format!("lowarc_overhead_{}_{}", std::process::id(), safe));
    let _ = std::fs::remove_dir_all(&root);

    let mut modules = Vec::new();
    for i in 0..module_count {
        let requires: Vec<String> = match wiring {
            Wiring::None => vec![],
            Wiring::Chain => if i == 0 { vec![] } else { vec![format!("m{}", i - 1)] },
            Wiring::FanIn => (0..i).map(|j| format!("m{j}")).collect(),
        };
        let dir = root.join(format!("m{i}"));
        write_noop_module(&dir, payload, partial);
        let mut m = spawn(&dir, &format!("m{i}"), requires);
        assert!(m.compile("", ""), "compile should succeed");
        assert!(m.start(&json!({})), "start should succeed");
        modules.push(m);
    }

    // Exactly what spawn_and_run does: a reply's publish is merged into shared under the module's
    // own id, so the next module's frame request carries it.
    let mut shared = serde_json::Map::<String, Value>::new();
    let mut wire = lowarc_studio_lib::runtime::process_module::SharedWire::new();
    let mut raw = lowarc_studio_lib::runtime::process_module::RawState::new();
    let wanted: std::collections::HashSet<String> = (0..module_count)
        .flat_map(|i| match wiring {
            Wiring::None => vec![],
            Wiring::Chain => if i == 0 { vec![] } else { vec![format!("m{}", i - 1)] },
            Wiring::FanIn => (0..i).map(|j| format!("m{j}")).collect(),
        })
        .collect();
    let tick = |modules: &Vec<ProcessModule>,
                shared: &mut serde_json::Map<String, Value>,
                wire: &mut lowarc_studio_lib::runtime::process_module::SharedWire,
                raw: &mut lowarc_studio_lib::runtime::process_module::RawState,
                out: &mut Vec<f64>| {
        for m in modules {
            let Some((_, reply, ms)) = m.frame(1.0 / 60.0, wire, false) else { continue };
            if let Some(publish) = reply.get("publish").and_then(|p| p.as_object()) {
                let entry = shared.entry(m.id.clone()).or_insert_with(|| Value::Object(Default::default()));
                entry.as_object_mut().unwrap().extend(publish.clone());
                // Mirrors the engine: only the keys that changed are serialised, then the entry
                // is assembled from the cached bytes of all of them.
                if wanted.contains(m.id.as_str()) {
                    let keys = raw.entry(m.id.clone()).or_default();
                    for (k, v) in publish {
                        if v.is_null() {
                            keys.remove(k);
                        } else {
                            keys.insert(k.clone(), serde_json::value::to_raw_value(v).unwrap());
                        }
                    }
                    wire.insert(m.id.clone(), serde_json::value::to_raw_value(keys).unwrap());
                }
            }
            out.push(ms);
        }
    };

    let mut warm = Vec::new();
    for _ in 0..20 {
        tick(&modules, &mut shared, &mut wire, &mut raw, &mut warm);
    }

    let mut per_module = Vec::with_capacity(frames * module_count);
    let mut per_frame = Vec::with_capacity(frames);
    for _ in 0..frames {
        let t = std::time::Instant::now();
        tick(&modules, &mut shared, &mut wire, &mut raw, &mut per_module);
        per_frame.push(t.elapsed().as_secs_f64() * 1000.0);
    }

    for m in &modules {
        m.stop_and_kill();
    }
    let _ = std::fs::remove_dir_all(&root);

    let (_, med_m, p95_m, _) = stats(per_module);
    let (min_f, med_f, p95_f, max_f) = stats(per_frame);
    let budget = 1000.0 / 60.0;
    println!(
        "  {:<40} per-module med {:>6.3}ms p95 {:>6.3}ms | frame min {:>6.3} med {:>7.3} p95 {:>7.3} max {:>7.3}ms | {:>5.1}% of a frame",
        label, med_m, p95_m, min_f, med_f, p95_f, max_f, (med_f / budget) * 100.0
    );
}

#[test]
#[ignore = "benchmark: run with --ignored --nocapture"]
fn what_the_per_frame_protocol_costs() {
    if !cfg!(windows) {
        return;
    }
    println!("
  A 60fps frame is 16.667ms. The modules do no work, so this is protocol only.");
    println!("  Wiring decides whether anyone CONSUMES what is published, which is the costly half.
");
    measure("4 modules, empty, unwired", 4, 0, 600, Wiring::None, false);
    measure("4 modules, 64KB, unwired", 4, 65536, 600, Wiring::None, false);
    println!();
    measure("4 modules, 64KB, chained", 4, 65536, 600, Wiring::Chain, false);
    measure("4 modules, 64KB, fan-in", 4, 65536, 600, Wiring::FanIn, false);
    println!();
    measure("4 modules, 8KB, fan-in", 4, 8192, 600, Wiring::FanIn, false);
    measure("8 modules, 8KB, fan-in", 8, 8192, 600, Wiring::FanIn, false);
    println!();
    println!("  The same payload, published whole every frame vs only when it changes:");
    measure("4 modules, 64KB, fan-in, republished", 4, 65536, 600, Wiring::FanIn, false);
    measure("4 modules, 64KB, fan-in, partial", 4, 65536, 600, Wiring::FanIn, true);
    println!();
}
