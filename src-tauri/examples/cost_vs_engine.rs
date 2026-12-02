// Drives two real modules through the real protocol, so the same scene can be timed against the
// same scene running normally in one process.
//
//     cargo run --release --example cost_vs_engine -- <dir-with-physics-and-render> <bodies> <frames>
//
// The point is not the modules themselves; it is the difference between this number and the same
// simulation with no boundary in it.

use lowarc_studio_lib::runtime::process_module::{ProcessDescriptor, ProcessModule, RawState, SharedWire};
use lowarc_studio_lib::runtime::runtime_loader::LogFn;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

fn spawn(dir: &std::path::Path, id: &str, bodies: usize, requires: Vec<String>) -> ProcessModule {
    let desc = ProcessDescriptor {
        command: "node".into(),
        args: vec!["module.mjs".into(), bodies.to_string()],
        wants_frames: true,
        timeout_ms: 30000,
    };
    let log: LogFn = Arc::new(|_, m| {
        if !m.is_empty() {
            eprintln!("  module: {m}");
        }
    });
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
    .expect("module spawns")
}

fn main() {
    let mut args = std::env::args().skip(1);
    let root = std::path::PathBuf::from(args.next().expect("module dir"));
    let bodies: usize = args.next().and_then(|s| s.parse().ok()).unwrap_or(200);
    let frames: usize = args.next().and_then(|s| s.parse().ok()).unwrap_or(400);

    let mut physics = spawn(&root.join("physics"), "physics", bodies, vec![]);
    let mut render = spawn(&root.join("render"), "render", bodies, vec!["physics".into()]);
    for m in [&mut physics, &mut render] {
        assert!(m.compile("", ""), "compile");
        assert!(m.start(&json!({})), "start");
    }
    let mods = vec![physics, render];

    let mut shared = serde_json::Map::<String, Value>::new();
    let mut wire = SharedWire::new();
    let mut raw = RawState::new();
    let mut per_frame = Vec::with_capacity(frames);
    let mut per_module: Vec<(f64, f64)> = Vec::with_capacity(frames);

    for i in 0..(frames + 60) {
        let t = std::time::Instant::now();
        let mut each = [0.0f64; 2];
        for (n, m) in mods.iter().enumerate() {
            let Some((_, reply, ms)) = m.frame(1.0 / 60.0, &wire, false) else { continue };
            each[n] = ms;
            if let Some(publish) = reply.get("publish").and_then(|p| p.as_object()) {
                let entry = shared.entry(m.id.clone()).or_insert_with(|| Value::Object(Default::default()));
                entry.as_object_mut().unwrap().extend(publish.clone());
                if m.id == "physics" {
                    let keys = raw.entry(m.id.clone()).or_default();
                    for (k, v) in publish {
                        keys.insert(k.clone(), serde_json::value::to_raw_value(v).unwrap());
                    }
                    wire.insert(m.id.clone(), serde_json::value::to_raw_value(keys).unwrap());
                }
            }
        }
        if i >= 60 {
            per_frame.push(t.elapsed().as_secs_f64() * 1000.0);
            per_module.push((each[0], each[1]));
        }
    }
    for m in &mods {
        m.stop_and_kill();
    }

    let med = |mut v: Vec<f64>| {
        v.sort_by(|a, b| a.partial_cmp(b).unwrap());
        v[v.len() / 2]
    };
    println!(
        "{}",
        json!({
            "bodies": bodies,
            "frameMs": med(per_frame),
            "physicsModuleMs": med(per_module.iter().map(|p| p.0).collect()),
            "renderModuleMs": med(per_module.iter().map(|p| p.1).collect()),
        })
    );
}
