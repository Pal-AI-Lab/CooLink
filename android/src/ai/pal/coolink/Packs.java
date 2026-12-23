package ai.pal.coolink;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * The figure packs the person imported: `packs/<id>/` holds a pack's own files, `packs/<id>.json` what the page needs of its
 * manifest. The page has read and checked the pack before it gets here; a pack counts once its .json is there.
 */
final class Packs {
  private static final Pattern ID = Pattern.compile("[a-z0-9-]+");
  private final File root;
  Packs(File dir) { root = new File(dir, "packs"); root.mkdirs(); }

  boolean has(String id) { return ID.matcher(id).matches() && entry(id).isFile(); }
  private File entry(String id) { return new File(root, id + ".json"); }
  /** `<id>/<path>` as a file, or null when it is not one of a pack's own. */
  File file(String path) throws IOException { File f = new File(root, path).getCanonicalFile(); return f.isFile() && f.getPath().startsWith(root.getCanonicalPath() + File.separator) && path.indexOf('/') > 0 ? f : null; }

  /** Starts a pack over: what an earlier import left goes first. */
  void begin(String id) throws IOException { check(id); remove(id); }
  void add(String id, String path, byte[] bytes) throws IOException {
    check(id);
    File dir = new File(root, id).getCanonicalFile(), f = new File(dir, path).getCanonicalFile();
    if (!f.getPath().startsWith(dir.getPath() + File.separator)) throw new IOException("outside the pack: " + path);
    f.getParentFile().mkdirs();
    Files.write(f.toPath(), bytes);
  }
  void finish(String id, String json) throws IOException { check(id); Files.write(entry(id).toPath(), json.getBytes(StandardCharsets.UTF_8)); }
  void remove(String id) throws IOException { check(id); entry(id).delete(); wipe(new File(root, id)); }

  String withBuiltIn(String builtIn) throws IOException {
    try {
      JSONArray all = new JSONArray(builtIn);
      File[] own = root.listFiles((d, n) -> n.endsWith(".json"));
      if (own != null) for (File f : own) all.put(new org.json.JSONObject(Pages.read(new FileInputStream(f))));
      return all.toString();
    } catch (JSONException e) { throw new IOException(e); }
  }
  private static void check(String id) throws IOException { if (!ID.matcher(id).matches()) throw new IOException("not a pack id: " + id); }
  private static void wipe(File f) { File[] in = f.listFiles(); if (in != null) for (File x : in) wipe(x); f.delete(); }
}
