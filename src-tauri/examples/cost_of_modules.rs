// What LowArc's module pipeline costs, against doing the same work the ordinary way.
//
//     cargo run --release --example cost_of_modules -- [ops] [frames]
//
// The same workload three times, so the difference between them is the only thing being measured:
// one producer builds a draw list every frame, three consumers each read all of it and add up a
// field. Trivial work on purpose, because the work is not the subject.
//
//   direct      one process, plain function calls, the data passed by reference.
//               What an ordinary engine does, and the floor for any of this.
//   serialised  one process, but the list is encoded to JSON and decoded between each step.
//               The cost of agreeing on a format, with no processes involved.
//   modules     four real LowArc modules over the real protocol: separate processes, a JSON
//               object per line, driven through ProcessModule exactly as a run does.
//
// Both sides are Rust, deliberately. A JavaScript module against a Rust engine would measure the
// languages rather than the pipeline. What a language-agnostic protocol costs is the subject;
// what any one language costs on top is a separate question and the author's to choose.

use lowarc_studio_lib::runtime::process_module::{ProcessDescriptor, ProcessModule, RawState, SharedWire};
use lowarc_studio_lib::runtime::runtime_loader::LogFn;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::Instant;

#[derive(Serialize, Deserialize, Clone)]
struct Op {
    op: String,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

fn build(ops: usize, frame: usize) -> Vec<Op> {
    (0..ops)
        .map(|i| Op { op: "rect".to_string(), x: (i + frame) as f64, y: i as f64, w: 10.0, h: 10.0 })
        .collect()
}

/// The consumer's work, identical in every variant: touch every op so nothing can be elided.
fn consume(ops: &[Op]) -> f64 {
    ops.iter().map(|o| o.x).sum()
}

fn stats(mut v: Vec<f64>) -> (f64, f64) {
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    (v[0], v[(v.len() - 1) / 2])
}

// ---------- acting as a module ----------

/// Speaks the real protocol on stdin/stdout. `producer` publishes the list; a consumer reads it
/// from `shared` and sums it, which is what a real consumer does with a gathered contract.
fn run_as_module(producer: bool, ops: usize) {
    let stdin = std::io::stdin();
    let mut reader = stdin.lock();
    let mut line = String::new();
    let mut frame = 0usize;
    loop {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) => {}
        }
        if line.trim().is_empty() {
            continue;
        }
        let Ok(msg) = serde_json::from_str::<Value>(&line) else { continue };
        let phase = msg.get("phase").and_then(|p| p.as_str()).unwrap_or("");
        let mut reply = json!({"ok": true});
        if phase == "frame" {
            if producer {
                frame += 1;
                reply["publish"] = json!({ "draw": build(ops, frame) });
            } else if let Some(list) = msg.pointer("/shared/producer/draw").and_then(|v| v.as_array()) {
                let parsed: Vec<Op> = list.iter().filter_map(|v| serde_json::from_value(v.clone()).ok()).collect();
                reply["publish"] = json!({ "sum": consume(&parsed) });
            }
        }
        let mut out = std::io::stdout();
        let _ = writeln!(out, "{reply}");
        let _ = out.flush();
        if phase == "stop" {
            return;
        }
    }
}

// ---------- the three variants ----------

fn direct(ops: usize, frames: usize) -> Vec<f64> {
    let mut times = Vec::with_capacity(frames);
    for f in 0..frames {
        let t = Instant::now();
        let list = build(ops, f);
        let mut total = 0.0;
        for _ in 0..3 {
            total += consume(&list);
        }
        std::hint::black_box(total);
        times.push(t.elapsed().as_secs_f64() * 1000.0);
    }
    times
}

fn serialised(ops: usize, frames: usize) -> Vec<f64> {
    let mut times = Vec::with_capacity(frames);
    for f in 0..frames {
        let t = Instant::now();
        let list = build(ops, f);
        let wire = serde_json::to_string(&list).unwrap();
        let mut total = 0.0;
        for _ in 0..3 {
            let decoded: Vec<Op> = serde_json::from_str(&wire).unwrap();
            total += consume(&decoded);
        }
        std::hint::black_box(total);
        times.push(t.elapsed().as_secs_f64() * 1000.0);
    }
    times
}

fn modules(ops: usize, frames: usize) -> Vec<f64> {
    let exe = std::env::current_exe().expect("own path");
    let dir = std::env::temp_dir().join(format!("lowarc_cost_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();

    let spawn_one = |id: &str, producer: bool, requires: Vec<String>| {
        let desc = ProcessDescriptor {
            command: exe.to_string_lossy().into_owned(),
            args: vec!["module".into(), if producer { "producer".into() } else { "consumer".into() }, ops.to_string()],
            wants_frames: true,
            timeout_ms: 20000,
        };
        let log: LogFn = Arc::new(|_, _| {});
        ProcessModule::spawn(
            &dir,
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
        .expect("module spawns")
    };

    let mut mods = vec![spawn_one("producer", true, vec![])];
    for i in 0..3 {
        mods.push(spawn_one(&format!("consumer{i}"), false, vec!["producer".into()]));
    }
    for m in &mut mods {
        assert!(m.compile("", ""));
        assert!(m.start(&json!({})));
    }

    let mut shared = serde_json::Map::<String, Value>::new();
    let mut wire = SharedWire::new();
    let mut raw = RawState::new();
    let tick = |shared: &mut serde_json::Map<String, Value>, wire: &mut SharedWire, raw: &mut RawState, out: &mut Vec<f64>| {
        let t = Instant::now();
        for m in &mods {
            let Some((_, reply, _)) = m.frame(1.0 / 60.0, wire, false) else { continue };
            if let Some(publish) = reply.get("publish").and_then(|p| p.as_object()) {
                let entry = shared.entry(m.id.clone()).or_insert_with(|| Value::Object(Default::default()));
                entry.as_object_mut().unwrap().extend(publish.clone());
                if m.id == "producer" {
                    let keys = raw.entry(m.id.clone()).or_default();
                    for (k, v) in publish {
                        keys.insert(k.clone(), serde_json::value::to_raw_value(v).unwrap());
                    }
                    wire.insert(m.id.clone(), serde_json::value::to_raw_value(keys).unwrap());
                }
            }
        }
        out.push(t.elapsed().as_secs_f64() * 1000.0);
    };

    let mut warm = Vec::new();
    for _ in 0..20 {
        tick(&mut shared, &mut wire, &mut raw, &mut warm);
    }
    let mut times = Vec::with_capacity(frames);
    for _ in 0..frames {
        tick(&mut shared, &mut wire, &mut raw, &mut times);
    }
    for m in &mods {
        m.stop_and_kill();
    }
    let _ = std::fs::remove_dir_all(&dir);
    times
}

fn main() {
    let mut args = std::env::args().skip(1);
    let first = args.next().unwrap_or_default();
    if first == "module" {
        let producer = args.next().as_deref() == Some("producer");
        let ops: usize = args.next().and_then(|s| s.parse().ok()).unwrap_or(2000);
        run_as_module(producer, ops);
        return;
    }

    let ops: usize = first.parse().unwrap_or(2000);
    let frames: usize = args.next().and_then(|s| s.parse().ok()).unwrap_or(300);
    let bytes = serde_json::to_string(&build(ops, 0)).unwrap().len();

    println!("\n  One producer, three consumers, {ops} draw ops a frame ({} KB as JSON).", bytes / 1024);
    println!("  A 60fps frame is 16.667ms.\n");

    let runs: Vec<(&str, Vec<f64>)> = vec![
        ("direct      one process, by reference", direct(ops, frames)),
        ("serialised  one process, JSON between steps", serialised(ops, frames)),
        ("modules     four processes, the real protocol", modules(ops, frames)),
    ];

    let floor = stats(runs[0].1.clone()).1;
    for (label, times) in &runs {
        let (min, med) = stats(times.clone());
        println!(
            "  {label:<46} min {min:>7.3}ms  med {med:>7.3}ms  {:>5.1}% of a frame  {:>6.1}x",
            (med / 16.667) * 100.0,
            med / floor
        );
    }
    println!();
}
