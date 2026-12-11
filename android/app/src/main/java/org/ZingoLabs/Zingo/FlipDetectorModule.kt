package org.ZingoLabs.Zingo

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class FlipDetectorModule(private val reactContext: ReactApplicationContext) :
        ReactContextBaseJavaModule(reactContext), SensorEventListener {

    private val sensors =
            reactContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val gravity =
            sensors.getDefaultSensor(Sensor.TYPE_GRAVITY)
                    ?: sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    private var listening = false
    private var facing: String? = null

    override fun getName(): String = "FlipDetector"

    @ReactMethod
    fun isAvailable(promise: Promise) {
        promise.resolve(gravity != null)
    }

    @ReactMethod
    fun start() {
        if (listening || gravity == null) {
            return
        }
        sensors.registerListener(this, gravity, SensorManager.SENSOR_DELAY_GAME)
        listening = true
    }

    @ReactMethod
    fun stop() {
        if (!listening) {
            return
        }
        sensors.unregisterListener(this)
        listening = false
        facing = null
    }

    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {}

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) {}

    override fun onSensorChanged(event: SensorEvent) {
        val z = event.values[2] / SensorManager.GRAVITY_EARTH
        val now =
                when {
                    z > UP_G -> "up"
                    z < -DOWN_G -> "down"
                    else -> "side"
                }
        if (now == facing) {
            return
        }
        facing = now
        val sample = Arguments.createMap()
        sample.putString("facing", now)
        reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("facing", sample)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun invalidate() {
        stop()
        super.invalidate()
    }

    private companion object {
        const val UP_G = 0.25f
        const val DOWN_G = 0.8f
    }
}
