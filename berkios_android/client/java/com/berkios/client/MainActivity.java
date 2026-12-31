package com.berkios.client;

import android.app.Activity;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Client générique BERKIOS pour Android : une page web locale (assets/www) qui exécute le moteur
 * Python du projet. Aucun code n'est généré par application.
 */
public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    private static final String HOST = "app.berkios";

    private WebView web;
    private TextToSpeech voice;
    private boolean voiceReady;
    private String[] waiting;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "BerkiosAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Assets());
        setContentView(web);
        voice = new TextToSpeech(this, this);
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    public void onInit(int status) {
        synchronized (this) {
            voiceReady = status == TextToSpeech.SUCCESS;
            if (voiceReady && waiting != null) {
                say(waiting[0], waiting[1], Float.parseFloat(waiting[2]));
                waiting = null;
            }
        }
    }

    private void say(String text, String language, float rate) {
        voice.setLanguage(Locale.forLanguageTag(language));
        voice.setSpeechRate(rate);
        voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "berkios");
    }

    @Override
    protected void onDestroy() {
        if (voice != null) voice.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Seules fonctions Android visibles depuis la page. */
    private class Bridge {
        @JavascriptInterface
        public void speak(String text, String language, float rate) {
            synchronized (MainActivity.this) {
                if (voiceReady) say(text, language, rate);
                else waiting = new String[] {text, language, String.valueOf(rate)};
            }
        }

        /** Fichiers écrits par Python dans son dossier personnel (progression, données). */
        @JavascriptInterface
        public synchronized String loadState() {
            File file = new File(getFilesDir(), "state.json");
            if (!file.exists()) return "";
            try (InputStream in = new FileInputStream(file)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] block = new byte[8192];
                for (int n; (n = in.read(block)) > 0; ) out.write(block, 0, n);
                return out.toString("UTF-8");
            } catch (IOException error) {
                return "";
            }
        }

        @JavascriptInterface
        public synchronized void saveState(String state) {
            File temporary = new File(getFilesDir(), "state.tmp");
            try (FileOutputStream out = new FileOutputStream(temporary)) {
                out.write(state.getBytes("UTF-8"));
                out.getFD().sync();
            } catch (IOException error) {
                return;
            }
            temporary.renameTo(new File(getFilesDir(), "state.json"));
        }
    }

    /** Sert assets/www à l'adresse https://app.berkios/ sans serveur ni réseau. */
    private class Assets extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (!HOST.equals(request.getUrl().getHost())) return null;
            String path = request.getUrl().getPath();
            String type = path.endsWith(".html") ? "text/html"
                    : path.endsWith(".js") || path.endsWith(".mjs") ? "text/javascript"
                    : path.endsWith(".css") ? "text/css"
                    : path.endsWith(".json") ? "application/json"
                    : path.endsWith(".wasm") ? "application/wasm"
                    : "application/octet-stream";
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-store");
            try {
                return new WebResourceResponse(type, "utf-8", 200, "OK", headers, getAssets().open("www" + path));
            } catch (IOException error) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                        new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return !url.startsWith("https://" + HOST + "/");  // la page ne quitte jamais l'application
        }
    }
}
