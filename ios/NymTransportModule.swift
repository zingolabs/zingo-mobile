//
//  NymTransportModule.swift
//  Zingo
//
//  The iOS half of Mixnet Mode, a mirror of the Android NymTransportModule.
//  It hosts the UniFFI proxy shim (`zingo_nym_proxy_ffi`) inside the app
//  process and offers its local SOCKS5 endpoint to the app layer, which hands
//  it to the wallet's `attach_mixnet` seam. The loopback socket, not a shared
//  compile unit, is the boundary between the two lockfile-incompatible stacks.
//
//  Lifecycle: `startMixnetTransport` (re)starts the proxy and resolves its
//  binding — the `host:port` endpoint and the Exit Node it bound, both of
//  which the wallet's attach seam requires. `stopMixnetTransport` tears the
//  proxy down for a session that goes Offline, and resolves on a process
//  that hosts no proxy: the outcome, not the transition, is the contract.
//  A proxy that dies on its own is caught by the shim's liveness monitor; the
//  observer clears the stored handle so a later re-enable starts afresh, while
//  the wallet's own probe surfaces the `died` mode the app polls.
//
//  Failures settle out of band as rejections under this module's operation
//  codes (ADRs 0002 and 0003), never prose in a resolved payload.

import Foundation
import React
import ZingoBindings

/// The identity decision for a proxy death report (#1227): a death may clear
/// only the handle its observer was started for. Closed so the observer must
/// render both verdicts.
enum HandleDeathVerdict {
  case clearStored
  case retainStored
}

/// Pure: the stored handle is cleared only when it is identically the one the
/// reporting observer watched. Reference identity is the contract, every start
/// stores the exact instance it created.
func verdictOnDeath(stored: MixnetProxyHandle?, watched: MixnetProxyHandle?) -> HandleDeathVerdict {
  if let stored, let watched, stored === watched {
    return .clearStored
  }
  return .retainStored
}

@objc(NymTransportModule)
class NymTransportModule: NSObject {

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  // One proxy per app process, shared across React context reloads.
  private static let handleLock = NSLock()
  private static var handle: MixnetProxyHandle?
  /// Why the proxy last died, kept for the app's journal: the system log it also
  /// goes to rotates within minutes.
  private static var lastDeathReason: String = ""

  /// Frees the stored handle and clears the slot before anything that can
  /// throw, so a failed restart never strands a stopped predecessor.
  private static func releaseHandle() {
    // stop() begins the ordered off-thread teardown at a known point, and
    // the ARC release of the last reference reaches the same idempotent
    // path through the Rust Drop.
    let stored = handle
    handle = nil
    stored?.stop()
  }

  /// The proxy-owner-remediates contract: a death report clears the stored
  /// handle and stops it, which begins the ordered teardown on a proxy whose
  /// dead endpoint the app layer never sees again. Recovery stays with the
  /// app's coordinator.
  ///
  /// Identity-checked (#1227): the observer speaks only for the handle it was
  /// started with, so a dying predecessor's late report cannot wipe a fresh
  /// replacement. `watched` is weak so the observer the Rust monitor retains
  /// never keeps the handle alive across the FFI boundary.
  private final class HandleClearingObserver: ProxyDeathObserver, @unchecked Sendable {
    /// The handle this observer speaks for, read and written under `handleLock`.
    weak var watched: MixnetProxyHandle?

    func onDeath(reason: ProxyDeathReason) {
      NSLog("[Native] mixnet proxy died: \(reason)")
      NymTransportModule.handleLock.lock()
      defer { NymTransportModule.handleLock.unlock() }
      NymTransportModule.lastDeathReason = "\(reason)"
      switch verdictOnDeath(stored: NymTransportModule.handle, watched: watched) {
      case .clearStored: NymTransportModule.releaseHandle()
      case .retainStored: break
      }
    }
  }

  /// One Exit Node drawn uniformly from those the Nym directory declares.
  private static func drawExitNode() throws -> String {
    guard let exitNode = try discoverExitNodes().randomElement() else {
      throw NSError(domain: "start_mixnet_transport", code: 2, userInfo: [
        NSLocalizedDescriptionKey: "the Nym directory declared no exit node",
      ])
    }
    return exitNode
  }

  // Proxy start/stop bootstraps and tears down the mixnet client, which can
  // run for seconds. Offload to a background queue so it never occupies the
  // module's method queue (mirrors RPCModule's FFI dispatch); the promise
  // settles back on main.
  @objc(startMixnetTransport:reject:)
  func startMixnetTransport(_ resolve: @escaping RCTPromiseResolveBlock,
                            reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .userInitiated).async {
      NymTransportModule.handleLock.lock()
      defer { NymTransportModule.handleLock.unlock() }
      do {
        NymTransportModule.releaseHandle()
        let observer = HandleClearingObserver()
        let started = try MixnetProxyHandle.start(exitNode: try NymTransportModule.drawExitNode(),
                                                  observer: observer)
        observer.watched = started
        NymTransportModule.handle = started
        let endpoint = started.socks5Endpoint()
        let address = "\(endpoint.host):\(endpoint.port)"
        guard let exitNode = started.exitNode() else {
          throw NSError(domain: "start_mixnet_transport", code: 1, userInfo: [
            NSLocalizedDescriptionKey: "the started proxy reported no exit node",
          ])
        }
        DispatchQueue.main.async {
          resolve(["socks5Addr": address, "exitNode": exitNode])
        }
      } catch {
        NSLog("[Native] nym start_mixnet_transport rejected. \(error)")
        DispatchQueue.main.async { reject("start_mixnet_transport", "\(error)", error) }
      }
    }
  }

  /// Hands over why the proxy last died, once, or an empty string when it has
  /// not died since the last time anyone asked.
  @objc(takeProxyDeathReason:reject:)
  func takeProxyDeathReason(_ resolve: @escaping RCTPromiseResolveBlock,
                            reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .userInitiated).async {
      NymTransportModule.handleLock.lock()
      defer { NymTransportModule.handleLock.unlock() }
      let taken = NymTransportModule.lastDeathReason
      NymTransportModule.lastDeathReason = ""
      DispatchQueue.main.async { resolve(taken) }
    }
  }

  /// Stops the hosted proxy, if one is running. Idempotent: stopping
  /// nothing is a success, so a session that never went online can still go
  /// Offline through the same call.
  @objc(stopMixnetTransport:reject:)
  func stopMixnetTransport(_ resolve: @escaping RCTPromiseResolveBlock,
                           reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .userInitiated).async {
      NymTransportModule.handleLock.lock()
      defer { NymTransportModule.handleLock.unlock() }
      NymTransportModule.releaseHandle()
      DispatchQueue.main.async { resolve(nil) }
    }
  }
}
