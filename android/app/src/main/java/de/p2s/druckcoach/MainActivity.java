package de.p2s.druckcoach;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import androidx.webkit.WebViewAssetLoader;

import java.io.IOException;
import java.io.OutputStream;

/**
 * Hüllt die eigenständige P2S-Druck-Coach-HTML (assets/index.html) in eine WebView.
 * Alles läuft lokal: keine Internet-Berechtigung, kein Server.
 */
public class MainActivity extends Activity {
    private static final int REQ_FILE = 1;
    private static final String HOST = "appassets.androidplatform.net";

    private WebView web;
    private ValueCallback<Uri[]> filePathCallback;

    // Zustand eines laufenden Speichervorgangs (JS -> Download-Ordner)
    private final Object saveLock = new Object();
    private OutputStream saveOut;
    private Uri saveUri;
    private String saveName;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0C0F14"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(true);

        web.addJavascriptInterface(new Bridge(), "P2SNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) { /* kein Browser vorhanden */ }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Speicher knapp (sehr große Dateien): App nicht abstürzen lassen, sondern neu laden
                view.loadUrl("https://" + HOST + "/assets/index.html");
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                // */* statt der accept-Liste: viele Android-Dateiauswahlen kennen ".3mf" nicht als Typ
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "3MF-Datei wählen"), REQ_FILE);
                } catch (Exception e) {
                    filePathCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl("https://" + HOST + "/assets/index.html");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE && filePathCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            filePathCallback.onReceiveValue(result);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        // Erst die Web-App fragen (Lexikon/Dialog schließen), sonst App beenden
        web.evaluateJavascript("(window.__p2sBack ? window.__p2sBack() : false)", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        synchronized (saveLock) {
            closeSaveQuietly(true);
        }
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private void toast(final String text) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show());
    }

    /** Meldet das Ergebnis eines Speichervorgangs an die Web-App (sichtbarer Hinweis dort). */
    private void reportSave(final boolean ok, final String message) {
        runOnUiThread(() -> web.evaluateJavascript(
                "window.__p2sSaveResult && window.__p2sSaveResult(" + ok + "," + JSONObject.quote(message) + ")", null));
    }

    private void closeSaveQuietly(boolean deleteUnfinished) {
        try {
            if (saveOut != null) saveOut.close();
        } catch (IOException ignored) { /* schon geschlossen */ }
        if (deleteUnfinished && saveUri != null) {
            try {
                getContentResolver().delete(saveUri, null, null);
            } catch (Exception ignored) { /* nichts zu löschen */ }
        }
        saveOut = null;
        saveUri = null;
    }

    /** Brücke JS -> Android: Dateien in Etappen (Base64) in den Ordner "Downloads/P2S-Druck-Coach" schreiben. */
    private class Bridge {
        @JavascriptInterface
        public void beginSave(String filename, String mime) {
            synchronized (saveLock) {
                closeSaveQuietly(true);
                try {
                    String safe = filename.replaceAll("[\\\\/:*?\"<>|]", "_");
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/P2S-Druck-Coach");
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    ContentResolver cr = getContentResolver();
                    saveUri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (saveUri == null) throw new IOException("MediaStore lieferte keine URI");
                    saveOut = cr.openOutputStream(saveUri);
                    saveName = safe;
                } catch (Exception e) {
                    closeSaveQuietly(true);
                    toast("Speichern nicht möglich: " + e.getMessage());
                    reportSave(false, "Speichern nicht möglich: " + e.getMessage());
                }
            }
        }

        @JavascriptInterface
        public void appendChunk(String base64) {
            synchronized (saveLock) {
                if (saveOut == null) return;
                try {
                    saveOut.write(Base64.decode(base64, Base64.DEFAULT));
                } catch (Exception e) {
                    closeSaveQuietly(true);
                    toast("Speichern abgebrochen: " + e.getMessage());
                    reportSave(false, "Speichern abgebrochen: " + e.getMessage());
                }
            }
        }

        @JavascriptInterface
        public void endSave() {
            synchronized (saveLock) {
                if (saveOut == null || saveUri == null) return;
                try {
                    saveOut.close();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(saveUri, v, null, null);
                    toast("Gespeichert: Downloads/P2S-Druck-Coach/" + saveName);
                    reportSave(true, "Gespeichert in Downloads/P2S-Druck-Coach/" + saveName);
                } catch (Exception e) {
                    toast("Speichern fehlgeschlagen: " + e.getMessage());
                    reportSave(false, "Speichern fehlgeschlagen: " + e.getMessage());
                } finally {
                    saveOut = null;
                    saveUri = null;
                }
            }
        }
    }
}
