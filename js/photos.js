(function (global) {
  const STORAGE_KEY = "newroz-tt-photos";
  const SIZE = 256;
  const MAX_CHARS = 45000; // a Google Sheets cell holds at most 50,000
  const PHOTO_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

  let photos = readLocal();

  function readLocal() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
    } catch (error) {
      console.warn("Could not keep the photo on this device", error);
    }
  }

  function isShared() {
    return Boolean(global.APP_CONFIG.photoUploadUrl);
  }

  function getPhoto(name) {
    const photo = photos[name];
    return PHOTO_PATTERN.test(photo || "") ? photo : null;
  }

  async function loadPhotos() {
    if (!isShared()) return;
    try {
      const response = await fetch(global.APP_CONFIG.photoUploadUrl, { cache: "no-store" });
      const result = await response.json();
      if (!result.photos) return;
      photos = result.photos;
      writeLocal();
    } catch (error) {
      console.warn("Could not load shared photos", error);
    }
  }

  // Crops to a centred square and shrinks, so any phone photo is small enough.
  async function shrink(file) {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas.getContext("2d").drawImage(
      image,
      (image.width - side) / 2, (image.height - side) / 2, side, side,
      0, 0, SIZE, SIZE
    );
    let quality = 0.85;
    let data = canvas.toDataURL("image/jpeg", quality);
    while (data.length > MAX_CHARS && quality > 0.3) {
      quality -= 0.1;
      data = canvas.toDataURL("image/jpeg", quality);
    }
    return data;
  }

  // An empty photo tells the shared store to remove it.
  async function sendShared(name, photo) {
    if (isShared()) {
      // text/plain keeps this a "simple" request, which Apps Script accepts.
      const response = await fetch(global.APP_CONFIG.photoUploadUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ name, photo })
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || "Change rejected");
    }
  }

  async function savePhoto(name, file) {
    const data = await shrink(file);
    await sendShared(name, data);
    photos[name] = data;
    writeLocal();
  }

  async function removePhoto(name) {
    await sendShared(name, "");
    delete photos[name];
    writeLocal();
  }

  global.TournamentPhotos = { getPhoto, loadPhotos, savePhoto, removePhoto, isShared };
})(window);
