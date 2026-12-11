import CoreMotion
import Foundation
import React

@objc(FlipDetector)
class FlipDetector: RCTEventEmitter {
  private static let upG = 0.25
  private static let downG = 0.8
  private let motion = CMMotionManager()
  private var facing: String?

  @objc
  override static func requiresMainQueueSetup() -> Bool {
    return false
  }

  override func supportedEvents() -> [String]! {
    return ["facing"]
  }

  @objc
  func isAvailable(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(motion.isDeviceMotionAvailable)
  }

  @objc
  func start() {
    if !motion.isDeviceMotionAvailable || motion.isDeviceMotionActive {
      return
    }
    motion.deviceMotionUpdateInterval = 0.02
    motion.startDeviceMotionUpdates(to: OperationQueue.main) { [weak self] data, _ in
      guard let self = self, let z = data?.gravity.z else {
        return
      }
      let now = z < -FlipDetector.upG ? "up" : z > FlipDetector.downG ? "down" : "side"
      if now == self.facing {
        return
      }
      self.facing = now
      self.sendEvent(withName: "facing", body: ["facing": now])
    }
  }

  @objc
  func stop() {
    motion.stopDeviceMotionUpdates()
    facing = nil
  }
}
