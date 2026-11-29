package com.awaazkhaata.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

/**
 * The voice feature records with MediaRecorder inside the WebView, so the app
 * itself must hold RECORD_AUDIO before the browser asks for the microphone.
 * Asking on first launch keeps the in-app mic button working on the first tap.
 */
public class MainActivity extends BridgeActivity {
    private static final int MIC_REQUEST_CODE = 4101;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.RECORD_AUDIO },
                    MIC_REQUEST_CODE);
        }
    }
}
