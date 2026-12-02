// Runs the real pacing loop, alone, for a fixed wall time with a tick that does nothing, so the
// CPU it burns is the loop's own. Measured from outside: the caller reads this process's CPU time.
//
//     cargo run --release --example driver_cpu -- <seconds> <fps>
//
// What it answers: the loop sleeps the bulk of each frame and spins the last stretch so frames
// land on their deadline. Spinning is not free, and in an editor meant to sit open all day the
// question is what that costs when nothing is happening.

use lowarc_studio_lib::runtime::driver;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;

fn main() {
    let secs: f64 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(3.0);
    let fps: u32 = std::env::args().nth(2).and_then(|s| s.parse().ok()).unwrap_or(60);

    let stop = Arc::new(AtomicBool::new(false));
    let pause = Arc::new(AtomicBool::new(false));
    let step = Arc::new(AtomicU32::new(0));

    let stopper = stop.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs_f64(secs));
        stopper.store(true, Ordering::SeqCst);
    });

    let mut ticks: u64 = 0;
    let started = std::time::Instant::now();
    driver::run(fps, &stop, &pause, &step, |_delta| {
        ticks += 1;
    });
    let wall = started.elapsed().as_secs_f64();

    // Ticks landing on target is the thing the spin is buying, so report it alongside the cost.
    println!("wall {wall:.3}s  ticks {ticks}  effective_fps {:.1}  target {fps}", ticks as f64 / wall);
}
