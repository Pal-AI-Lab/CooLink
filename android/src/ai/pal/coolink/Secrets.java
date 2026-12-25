package ai.pal.coolink;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** The pairing, which opens the person's computer: written down only under a key the system holds and never gives out. */
final class Secrets {
  private static final String STORE = "AndroidKeyStore", KEY = "coolink", HOW = "AES/GCM/NoPadding";
  private static final int IV = 12, TAG_BITS = 128;
  private final SharedPreferences kept;

  Secrets(Context app) { kept = app.getSharedPreferences("secrets", Context.MODE_PRIVATE); }

  /** Null when there is none, or when the system no longer opens it: then the phone is paired again. */
  String get(String name) {
    String text = kept.getString(name, null);
    if (text == null) return null;
    try {
      byte[] all = Base64.decode(text, Base64.NO_WRAP);
      Cipher c = Cipher.getInstance(HOW);
      c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(TAG_BITS, all, 0, IV));
      return new String(c.doFinal(all, IV, all.length - IV), StandardCharsets.UTF_8);
    } catch (GeneralSecurityException | IOException | RuntimeException e) { Log.e(Body.TAG, "cannot open " + name, e); return null; }
  }
  /** Null forgets it. */
  void set(String name, String value) throws IOException {
    SharedPreferences.Editor to = kept.edit();
    if (value == null) to.remove(name);
    else try {
      Cipher c = Cipher.getInstance(HOW);
      c.init(Cipher.ENCRYPT_MODE, key());
      byte[] iv = c.getIV(), made = c.doFinal(value.getBytes(StandardCharsets.UTF_8)), all = new byte[IV + made.length];
      System.arraycopy(iv, 0, all, 0, IV);
      System.arraycopy(made, 0, all, IV, made.length);
      to.putString(name, Base64.encodeToString(all, Base64.NO_WRAP));
    } catch (GeneralSecurityException e) { throw new IOException(e); }
    if (!to.commit()) throw new IOException("not written: " + name);
  }

  private static SecretKey key() throws GeneralSecurityException, IOException {
    KeyStore store = KeyStore.getInstance(STORE);
    store.load(null);
    if (store.getKey(KEY, null) instanceof SecretKey) return (SecretKey) store.getKey(KEY, null);
    KeyGenerator make = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
    make.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
    return make.generateKey();
  }
}
