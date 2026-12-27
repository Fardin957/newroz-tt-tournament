(function (global) {
  const STORAGE_KEY = "newroz-tt-photos";
  const PENDING_KEY = "newroz-tt-photos-pending";
  const MIGRATED_KEY = "newroz-tt-photos-migrated";
  const KEYS_KEY = "newroz-tt-photo-keys";
  const SIZE = 256;
  const MAX_CHARS = 45000; // a Google Sheets cell holds at most 50,000
  const PHOTO_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

  let photos = readLocal();

  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (error) {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn("Could not keep the photo on this device", error);
    }
  }

  function readLocal() {
    return readJson(STORAGE_KEY) || {};
  }

  function writeLocal() {
    writeJson(STORAGE_KEY, photos);
  }

  function readPending() {
    return readJson(PENDING_KEY) || {};
  }

  function writePending(pending) {
    writeJson(PENDING_KEY, pending);
  }

  function readKeys() {
    return readJson(KEYS_KEY) || {};
  }

  function writeKeys(keys) {
    writeJson(KEYS_KEY, keys);
  }

  function getToken(name) {
    return String(readKeys()[name] || "");
  }

  function saveToken(name, token) {
    const keys = readKeys();
    if (token) keys[name] = token;
    else delete keys[name];
    writeKeys(keys);
  }

  function newToken() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  function ownerToken(name) {
    const existing = getToken(name);
    if (existing) return existing;
    const token = newToken();
    saveToken(name, token);
    return token;
  }

  function pendingEntry(name, value) {
    if (!value) return { photo: "", token: getToken(name) };
    if (typeof value === "string") return { photo: value, token: getToken(name) };
    return { photo: value.photo || "", token: value.token || getToken(name) };
  }

  function markPending(name, photo, token) {
    const pending = readPending();
    pending[name] = { photo: photo || "", token: token || "" };
    writePending(pending);
  }

  function clearPending(name) {
    const pending = readPending();
    if (!(name in pending)) return;
    delete pending[name];
    writePending(pending);
  }

  function isShared() {
    return Boolean(global.APP_CONFIG.photoUploadUrl);
  }

  function cleanPhoto(photo) {
    const value = String(photo || "").replace(/\s+/g, "");
    return PHOTO_PATTERN.test(value) ? value : "";
  }

  function cleanPhotos(raw) {
    const next = {};
    Object.keys(raw || {}).forEach((name) => {
      const photo = cleanPhoto(raw[name]);
      if (name && photo) next[name] = photo;
    });
    return next;
  }

  function getPhoto(name) {
    return cleanPhoto(photos[name]) || null;
  }

  function canRemove(name) {
    return Boolean(getPhoto(name) && getToken(name));
  }

  function dropMissingKeys(shared) {
    const keys = readKeys();
    let changed = false;
    Object.keys(keys).forEach((name) => {
      if (!shared[name] && !readPending()[name]) {
        delete keys[name];
        changed = true;
      }
    });
    if (changed) writeKeys(keys);
  }

  async function readStore() {
    const response = await fetch(global.APP_CONFIG.photoUploadUrl, {
      cache: "no-store",
      redirect: "follow"
    });
    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (error) {
      throw new Error("The photo store did not respond");
    }
    if (!result || typeof result.photos !== "object" || result.photos == null) {
      throw new Error("The photo store did not respond");
    }
    return cleanPhotos(result.photos);
  }

  function applyPending(shared) {
    const next = { ...shared };
    const pending = readPending();
    Object.keys(pending).forEach((name) => {
      const photo = pendingEntry(name, pending[name]).photo;
      if (photo) next[name] = photo;
      else delete next[name];
    });
    return next;
  }

  async function retryPending() {
    const pending = readPending();
    const names = Object.keys(pending);
    for (let i = 0; i < names.length; i += 1) {
      const name = names[i];
      const entry = pendingEntry(name, pending[name]);
      try {
        await sendShared(name, entry.photo, entry.token || getToken(name));
        clearPending(name);
        if (!entry.photo) saveToken(name, "");
      } catch (error) {
        console.warn("Could not finish a pending photo change", error);
      }
    }
  }

  async function migrateLocalPhotos(shared) {
    if (localStorage.getItem(MIGRATED_KEY) === "1") return shared;
    const next = { ...shared };
    const names = Object.keys(photos);
    for (let i = 0; i < names.length; i += 1) {
      const name = names[i];
      const photo = cleanPhoto(photos[name]);
      if (!photo || next[name]) continue;
      const token = ownerToken(name);
      markPending(name, photo, token);
      try {
        await sendShared(name, photo, token);
        clearPending(name);
        next[name] = photo;
      } catch (error) {
        console.warn("Could not share a photo already on this device", error);
      }
    }
    try {
      localStorage.setItem(MIGRATED_KEY, "1");
    } catch (error) {
      console.warn("Could not mark photo sharing as migrated", error);
    }
    return next;
  }

  async function loadPhotos() {
    photos = { ...readLocal(), ...photos };
    if (!isShared()) return;
    try {
      await retryPending();
      let shared = await readStore();
      shared = await migrateLocalPhotos(shared);
      dropMissingKeys(shared);
      photos = applyPending(shared);
      writeLocal();
    } catch (error) {
      console.warn("Could not load shared photos", error);
      photos = applyPending(photos);
    }
  }

  async function decodeImage(file) {
    if (!file) throw new Error("Choose a photo first.");
    if (typeof createImageBitmap === "function") {
      try {
        return await createImageBitmap(file);
      } catch (error) {
        // Phone formats such as HEIC often fail here, so try a normal image load next.
      }
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      if (image.decode) await image.decode();
      else {
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("unreadable"));
        });
      }
      return image;
    } catch (error) {
      throw new Error("This photo could not be read. Try a JPG or PNG.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function drawSquare(image, size) {
    const width = image.width || image.naturalWidth;
    const height = image.height || image.naturalHeight;
    const side = Math.min(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    canvas.getContext("2d").drawImage(
      image,
      (width - side) / 2, (height - side) / 2, side, side,
      0, 0, size, size
    );
    return canvas;
  }

  function shrinkCanvas(canvas) {
    let quality = 0.85;
    let data = canvas.toDataURL("image/jpeg", quality);
    while (data.length > MAX_CHARS && quality > 0.35) {
      quality -= 0.1;
      data = canvas.toDataURL("image/jpeg", quality);
    }
    return data;
  }

  // Crops to a centred square and shrinks, so any phone photo is small enough.
  async function shrink(file) {
    const image = await decodeImage(file);
    let size = SIZE;
    let data = shrinkCanvas(drawSquare(image, size));
    while (data.length > MAX_CHARS && size > 96) {
      size -= 32;
      data = shrinkCanvas(drawSquare(image, size));
    }
    if (image.close) image.close();
    const photo = cleanPhoto(data);
    if (!photo) throw new Error("This photo could not be prepared. Try a JPG or PNG.");
    if (photo.length > MAX_CHARS) throw new Error("The photo is still too large. Try another image.");
    return photo;
  }

  // An empty photo tells the shared store to remove it.
  async function sendShared(name, photo, token) {
    if (!isShared()) return;
    let result = null;
    try {
      // text/plain keeps this a "simple" request, which Apps Script accepts.
      const response = await fetch(global.APP_CONFIG.photoUploadUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ name, photo, token: token || "" }),
        redirect: "follow",
        cache: "no-store"
      });
      const text = await response.text();
      result = JSON.parse(text);
    } catch (error) {
      result = null;
    }
    if (result && result.ok) return;
    if (result && result.ok === false) throw new Error(result.error || "Change rejected");

    // Apps Script redirects after saving. Some phones then show the load reply
    // instead of {ok:true}, so confirm the sheet actually changed.
    const shared = await readStore();
    if (photo) {
      if (shared[name] === photo) return;
      throw new Error("The photo did not reach the Google Sheet. Please try again.");
    }
    if (!shared[name]) return;
    throw new Error("The photo could not be removed from the Google Sheet.");
  }

  async function savePhoto(name, file) {
    if (getPhoto(name) && !getToken(name)) {
      throw new Error("Only the phone that uploaded this photo can change it.");
    }
    const data = await shrink(file);
    const token = ownerToken(name);
    photos[name] = data;
    writeLocal();
    if (!isShared()) return;
    markPending(name, data, token);
    await sendShared(name, data, token);
    clearPending(name);
  }

  async function removePhoto(name) {
    const token = getToken(name);
    if (!token) throw new Error("Only the phone that uploaded this photo can remove it.");
    delete photos[name];
    writeLocal();
    if (!isShared()) {
      saveToken(name, "");
      return;
    }
    markPending(name, "", token);
    await sendShared(name, "", token);
    clearPending(name);
    saveToken(name, "");
  }

  global.TournamentPhotos = { getPhoto, loadPhotos, savePhoto, removePhoto, isShared, canRemove };
})(window);
