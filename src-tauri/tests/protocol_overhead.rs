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
fn write_noop_module(dir: &std::path::Path, payload: usize) {
    std::fs::create_dir_all(dir).unwrap();
    std::fs::write(
        dir.join("module.js"),
        format!(
            r#"
const PAYLOAD = "x".repeat({payload});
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
    if (msg.phase === "frame" && PAYLOAD.length) reply.publish = {{ blob: PAYLOAD }};
    process.stdout.write(JSON.stringify(reply) + "\n");
    if (msg.phase === "stop") process.exit(0);
  }}
}});
"#
        ),
    )
    .unwrap();
}

fn spawn(dir: &std::path::Path, id: &str) -> ProcessModule {
    let desc: ProcessDescriptor =
        serde_json::from_str(r#"{"command":"node","args":["module.js"],"wantsFrames":true,"timeoutMs":10000}"#).unwrap();
    let log: LogFn = Arc::new(|_, _| {});
    ProcessModule::spawn(
        dir,
        &desc,
        id.to_string(),
        id.to_string(),
        vec![],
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

/// One line of results per scenario.
fn measure(label: &str, module_count: usize, payload: usize, frames: usize) {
    let root = std::env::temp_dir().join(format!("lowarc_overhead_{}_{}", std::process::id(), label.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect::<String>()));
    let _ = std::fs::remove_dir_all(&root);

    let mut modules = Vec::new();
    for i in 0..module_count {
        let dir = root.join(format!("m{i}"));
        write_noop_module(&dir, payload);
        let mut m = spawn(&dir, &format!("m{i}"));
        assert!(m.compile("", ""), "compile should succeed");
        assert!(m.start(&json!({})), "start should succeed");
        modules.push(m);
    }

    let shared = serde_json::Map::<String, Value>::new();
    // Discard the first few: the first frame through a fresh pipe is not representative.
    for _ in 0..20 {
        for m in &modules {
            m.frame(1.0 / 60.0, &shared);
        }
    }

    let mut per_module = Vec::with_capacity(frames * module_count);
    let mut per_frame = Vec::with_capacity(frames);
    for _ in 0..frames {
        let t = std::time::Instant::now();
        for m in &modules {
            if let Some((_, _, ms)) = m.frame(1.0 / 60.0, &shared) {
                per_module.push(ms);
            }
        }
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
        "  {:<34} per-module med {:>6.3}ms p95 {:>6.3}ms | whole frame min {:>6.3} med {:>6.3} p95 {:>6.3} max {:>6.3}ms | {:>5.1}% of a 60fps frame",
        label,
        med_m,
        p95_m,
        min_f,
        med_f,
        p95_f,
        max_f,
        (med_f / budget) * 100.0
    );
}

#[test]
#[ignore = "benchmark: run with --ignored --nocapture"]
fn what_the_per_frame_protocol_costs() {
    if !cfg!(windows) {
        return;
    }
    println!("\n  A 60fps frame is 16.667ms. The module does nothing, so this is protocol only.\n");
    measure("1 module, empty", 1, 0, 600);
    measure("2 modules, empty", 2, 0, 600);
    measure("4 modules, empty  <- the doc's case", 4, 0, 600);
    measure("8 modules, empty", 8, 0, 600);
    measure("4 modules, 1KB published each", 4, 1024, 600);
    measure("4 modules, 64KB published each", 4, 65536, 600);
    println!();
}
