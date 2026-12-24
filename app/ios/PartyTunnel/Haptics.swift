import CoreHaptics

/// The Taptic Engine. What to play is decided by the game (js/native.js); here it is only played, as soon as possible.
final class Haptics {
    static let available = CHHapticEngine.capabilitiesForHardware().supportsHaptics     // false on iPad and in the simulator

    private var engine: CHHapticEngine?
    private var running = false
    private var playing = false

    /// During a song the engine stays on, so that a tap has nothing to wait for.
    func setPlaying(_ on: Bool) {
        playing = on
        guard Haptics.available else { return }
        if on { ready() } else { engine?.stop(); running = false }
    }

    /// taps: [[seconds from now, intensity 0-1, sharpness 0-1], ...]
    func play(_ taps: [[Double]]) {
        guard Haptics.available, !taps.isEmpty, ready(), let engine else { return }
        let events = taps.filter { $0.count == 3 }.map {
            CHHapticEvent(eventType: .hapticTransient, parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: Float($0[1])),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: Float($0[2])),
            ], relativeTime: $0[0])
        }
        do {
            try engine.makePlayer(with: CHHapticPattern(events: events, parameters: [])).start(atTime: CHHapticTimeImmediate)
        } catch {
            running = false                     // the next tap starts it again
        }
    }

    @discardableResult
    private func ready() -> Bool {
        if running { return true }
        do {
            let engine = try self.engine ?? make()
            self.engine = engine
            try engine.start()
            running = true
        } catch {
            engine = nil
        }
        return running
    }

    private func make() throws -> CHHapticEngine {
        let engine = try CHHapticEngine()
        engine.playsHapticsOnly = true          // starts sooner and leaves the music alone
        engine.isAutoShutdownEnabled = true     // outside a song it rests by itself
        engine.stoppedHandler = { [weak self] _ in DispatchQueue.main.async { self?.running = false } }
        engine.resetHandler = { [weak self] in
            DispatchQueue.main.async {
                guard let self else { return }
                self.running = false
                if self.playing { self.ready() }
            }
        }
        return engine
    }
}
