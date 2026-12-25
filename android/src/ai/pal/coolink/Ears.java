package ai.pal.coolink;

import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One line at a time from the phone's own speech recognition: `heard {text, final}` as the words come, and `deaf {why}`
 * when a line ends with nothing. The page decides when to listen again.
 */
final class Ears {
  private final Body body;
  private final Host host;
  private SpeechRecognizer on;
  /** The line asked for last, while the system still asks the person about the microphone; 0 once it is let go of. */
  private int wanted, lines;
  Ears(Body body, Host host) { this.body = body; this.host = host; }

  boolean can() { return SpeechRecognizer.isRecognitionAvailable(body.app); }

  /** Answers "ok" once it listens, else why not: "none" on a phone without speech recognition, "denied" without the microphone. */
  void listen(String lang, Host.Answer answer) {
    if (!can()) { answer.to("none"); return; }
    MainActivity a = body.shown();
    if (a == null) { answer.to("denied"); return; }
    int line = wanted = ++lines;
    a.askFor("android.permission.RECORD_AUDIO", (ok) -> {
      if (!ok) { answer.to("denied"); return; }
      // the button was let go of while the system asked: nobody is speaking any more
      if (wanted == line) begin(lang); else deaf("nothing");
      answer.to("ok");
    });
  }
  private void begin(String lang) {
    drop();
    SpeechRecognizer r = on = SpeechRecognizer.createSpeechRecognizer(body.app);
    r.setRecognitionListener(new RecognitionListener() {
      private String last = "";
      @Override public void onPartialResults(Bundle b) { String t = best(b); if (on == r && !t.isEmpty()) tell(last = t, false); }
      @Override public void onResults(Bundle b) { if (on != r) return; String t = best(b); drop(); if (t.isEmpty()) deaf("nothing"); else tell(t, true); }
      @Override public void onError(int code) {
        if (on != r) return;
        drop();
        if (!last.isEmpty()) tell(last, true); else deaf(code == SpeechRecognizer.ERROR_NO_MATCH || code == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "nothing" : "error " + code);
      }
      @Override public void onReadyForSpeech(Bundle b) { }
      @Override public void onBeginningOfSpeech() { }
      @Override public void onRmsChanged(float v) { }
      @Override public void onBufferReceived(byte[] b) { }
      @Override public void onEndOfSpeech() { }
      @Override public void onEvent(int type, Bundle b) { }
    });
    r.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
  }
  /** The person let go of the button: what was said so far is the line. */
  void enough() { wanted = 0; if (on != null) on.stopListening(); }
  void drop() { wanted = 0; SpeechRecognizer r = on; on = null; if (r != null) r.destroy(); }

  private static String best(Bundle b) { List<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION); return l == null || l.isEmpty() ? "" : l.get(0).trim(); }
  private void tell(String text, boolean last) { try { host.emit("heard", new JSONObject().put("text", text).put("final", last)); } catch (JSONException e) { throw new IllegalStateException(e); } }
  private void deaf(String why) { try { host.emit("deaf", new JSONObject().put("why", why)); } catch (JSONException e) { throw new IllegalStateException(e); } }
}
