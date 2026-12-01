import CoreMotion
import Foundation
import React

@objc(FlipDetector)
class FlipDetector: RCTEventEmitter {
  private static let downG = 0.5
  private let motion = CMMotionManager()
  private var lastDown: Bool?

  @objc
  override static func requiresMainQueueSetup() -> Bool {
    return false
  }

  override func supportedEvents() -> [String]! {
    return ["faceDown"]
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
      let down = z > FlipDetector.downG ? true : z < 0 ? false : self.lastDown ?? false
      if down == self.lastDown {
        return
      }
      self.lastDown = down
      self.sendEvent(withName: "faceDown", body: ["down": down])
    }
  }

  @objc
  func stop() {
    motion.stopDeviceMotionUpdates()
    lastDown = nil
  }
}
