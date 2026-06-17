const cameraPreview = document.getElementById("cameraPreview");
const recordedVideo = document.getElementById("recordedVideo");

const startCameraBtn = document.getElementById("startCameraBtn");
const focusModeBtn = document.getElementById("focusModeBtn");
const startRecordBtn = document.getElementById("startRecordBtn");
const pauseRecordBtn = document.getElementById("pauseRecordBtn");
const stopRecordBtn = document.getElementById("stopRecordBtn");
const downloadBtn = document.getElementById("downloadBtn");
const openVideoBtn = document.getElementById("openVideoBtn");

const playPromptMobileBtn = document.getElementById("playPromptMobileBtn");
const pausePromptMobileBtn = document.getElementById("pausePromptMobileBtn");
const resetPromptMobileBtn = document.getElementById("resetPromptMobileBtn");

const cameraSelect = document.getElementById("cameraSelect");
const micSelect = document.getElementById("micSelect");

const recordStatus = document.getElementById("recordStatus");
const recordTimer = document.getElementById("recordTimer");

const videoWrapper = document.getElementById("videoWrapper");
const prompterBox = document.getElementById("prompterBox");
const prompterText = document.getElementById("prompterText");

const promptInput = document.getElementById("promptInput");
const applyPromptBtn = document.getElementById("applyPromptBtn");
const togglePromptBtn = document.getElementById("togglePromptBtn");
const playPromptBtn = document.getElementById("playPromptBtn");
const pausePromptBtn = document.getElementById("pausePromptBtn");
const resetPromptBtn = document.getElementById("resetPromptBtn");

const directionSelect = document.getElementById("directionSelect");
const speedRange = document.getElementById("speedRange");
const fontSizeRange = document.getElementById("fontSizeRange");
const paddingRange = document.getElementById("paddingRange");
const boxWidthRange = document.getElementById("boxWidthRange");
const boxHeightRange = document.getElementById("boxHeightRange");
const opacityRange = document.getElementById("opacityRange");
const textColorInput = document.getElementById("textColorInput");
const bgColorInput = document.getElementById("bgColorInput");

const speedValue = document.getElementById("speedValue");
const fontSizeValue = document.getElementById("fontSizeValue");
const paddingValue = document.getElementById("paddingValue");
const boxWidthValue = document.getElementById("boxWidthValue");
const boxHeightValue = document.getElementById("boxHeightValue");
const opacityValue = document.getElementById("opacityValue");

let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordedBlobUrl = null;
let recordedFile = null;

let recordingStream = null;
let mirrorCanvas = null;
let mirrorCanvasContext = null;
let mirrorAnimationId = null;

let timerInterval = null;
let recordingSeconds = 0;

let promptAnimationId = null;
let promptPlaying = false;
let lastAnimationTime = null;
let promptOffset = 0;

let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

let touchStartY = 0;
let touchStartX = 0;

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

async function loadDevices() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;

    const devices = await navigator.mediaDevices.enumerateDevices();

    const currentCameraValue = cameraSelect.value;
    const currentMicValue = micSelect.value;

    cameraSelect.innerHTML = "";
    micSelect.innerHTML = "";

    const cameras = devices.filter(device => device.kind === "videoinput");
    const microphones = devices.filter(device => device.kind === "audioinput");

    if (cameras.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "Kamera tidak ditemukan";
      cameraSelect.appendChild(option);
    }

    cameras.forEach((camera, index) => {
      const option = document.createElement("option");
      option.value = camera.deviceId;
      option.textContent = camera.label || `Kamera ${index + 1}`;
      cameraSelect.appendChild(option);
    });

    if (microphones.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "Microphone default";
      micSelect.appendChild(option);
    }

    microphones.forEach((mic, index) => {
      const option = document.createElement("option");
      option.value = mic.deviceId;
      option.textContent = mic.label || `Microphone ${index + 1}`;
      micSelect.appendChild(option);
    });

    if (currentCameraValue) cameraSelect.value = currentCameraValue;
    if (currentMicValue) micSelect.value = currentMicValue;

  } catch (error) {
    console.error("Gagal memuat device:", error);
  }
}

async function startCamera() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Browser ini belum mendukung akses kamera. Gunakan Safari, Chrome, atau Edge terbaru.");
      return;
    }

    stopCurrentStream();

    const selectedCameraId = cameraSelect.value;
    const selectedMicId = micSelect.value;
    const isMobile = isMobileDevice();

    const videoQuality = isMobile
      ? {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 30 }
        }
      : {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 60 }
        };

    const videoConstraints = selectedCameraId
      ? {
          deviceId: { exact: selectedCameraId },
          ...videoQuality
        }
      : {
          facingMode: { ideal: "user" },
          ...videoQuality
        };

    const audioConstraints = selectedMicId
      ? {
          deviceId: { exact: selectedMicId },
          echoCancellation: true,
          noiseSuppression: true
        }
      : {
          echoCancellation: true,
          noiseSuppression: true
        };

    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: audioConstraints
    });

    cameraPreview.srcObject = mediaStream;
    await cameraPreview.play();

    startRecordBtn.disabled = false;
    startCameraBtn.textContent = "Restart Camera";
    updateStatus("Ready", "ready");

    await loadDevices();

  } catch (error) {
    console.error("Gagal mengakses kamera/microphone:", error);
    alert(
      "Kamera atau microphone tidak bisa diakses.\n\n" +
      "Pastikan link memakai HTTPS, izin kamera Allow, dan kamera tidak sedang dipakai aplikasi lain."
    );
  }
}

function stopCurrentStream() {
  stopMirrorRecordingStream();

  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop());
    mediaStream = null;
  }
}

function getSupportedMimeType() {
  if (!window.MediaRecorder) return null;

  const types = [
    "video/mp4",
    "video/mp4;codecs=h264,aac",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm"
  ];

  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }

  return "";
}

function createMirroredVideoStream() {
  if (!mediaStream) {
    throw new Error("Media stream belum aktif.");
  }

  stopMirrorRecordingStream();

  const videoTrack = mediaStream.getVideoTracks()[0];
  const audioTracks = mediaStream.getAudioTracks();

  const settings = videoTrack.getSettings();

  const width = settings.width || (isMobileDevice() ? 1280 : 1920);
  const height = settings.height || (isMobileDevice() ? 720 : 1080);
  const fps = isMobileDevice() ? 30 : 60;

  mirrorCanvas = document.createElement("canvas");
  mirrorCanvas.width = width;
  mirrorCanvas.height = height;

  mirrorCanvasContext = mirrorCanvas.getContext("2d");

  function drawMirrorFrame() {
    if (!mirrorCanvasContext || !cameraPreview.videoWidth) {
      mirrorAnimationId = requestAnimationFrame(drawMirrorFrame);
      return;
    }

    mirrorCanvasContext.save();
    mirrorCanvasContext.clearRect(0, 0, width, height);
    mirrorCanvasContext.translate(width, 0);
    mirrorCanvasContext.scale(-1, 1);
    mirrorCanvasContext.drawImage(cameraPreview, 0, 0, width, height);
    mirrorCanvasContext.restore();

    mirrorAnimationId = requestAnimationFrame(drawMirrorFrame);
  }

  drawMirrorFrame();

  const canvasStream = mirrorCanvas.captureStream(fps);
  const canvasVideoTrack = canvasStream.getVideoTracks()[0];

  recordingStream = new MediaStream([
    canvasVideoTrack,
    ...audioTracks
  ]);

  return recordingStream;
}

function stopMirrorRecordingStream() {
  if (mirrorAnimationId) {
    cancelAnimationFrame(mirrorAnimationId);
    mirrorAnimationId = null;
  }

  if (recordingStream) {
    recordingStream.getTracks().forEach(track => {
      if (track.kind === "video") {
        track.stop();
      }
    });
    recordingStream = null;
  }

  mirrorCanvas = null;
  mirrorCanvasContext = null;
}

function startRecording() {
  if (!mediaStream) {
    alert("Aktifkan kamera terlebih dahulu dengan tombol Start Camera.");
    return;
  }

  if (!window.MediaRecorder) {
    alert("Browser ini belum mendukung perekaman video langsung dari web.");
    return;
  }

  recordedChunks = [];
  clearOldRecordingUrl();

  const mimeType = getSupportedMimeType();

  let options = {
    videoBitsPerSecond: isMobileDevice() ? 1200000 : 8000000,
    audioBitsPerSecond: isMobileDevice() ? 64000 : 128000
  };

  if (mimeType) {
    options.mimeType = mimeType;
  }

  try {
    const streamToRecord = createMirroredVideoStream();

    try {
      mediaRecorder = new MediaRecorder(streamToRecord, options);
    } catch (error) {
      console.warn("MimeType/bitrate tidak cocok, mencoba default:", error);
      mediaRecorder = new MediaRecorder(streamToRecord);
    }

    mediaRecorder.ondataavailable = function (event) {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = function () {
      setTimeout(() => {
        createRecordingFile();
        stopMirrorRecordingStream();
      }, 500);
    };

    mediaRecorder.start(1000);

    startRecordBtn.disabled = true;
    pauseRecordBtn.disabled = false;
    stopRecordBtn.disabled = false;
    startCameraBtn.disabled = true;

    updateStatus("Recording", "recording");
    resetTimer();
    startTimer();

  } catch (error) {
    stopMirrorRecordingStream();
    console.error("Gagal mulai recording:", error);
    alert("Recording gagal dimulai. Coba refresh halaman dan gunakan browser terbaru.");
  }
}

function createRecordingFile() {
  if (recordedChunks.length === 0) {
    alert("Video gagal dibuat karena data rekaman kosong.");
    return;
  }

  const finalType = mediaRecorder?.mimeType || "video/webm";
  const blob = new Blob(recordedChunks, { type: finalType });
  const fileName = createFileName(finalType);

  recordedBlobUrl = URL.createObjectURL(blob);
  recordedFile = new File([blob], fileName, { type: finalType });

  recordedVideo.src = recordedBlobUrl;
  recordedVideo.controls = true;
  recordedVideo.playsInline = true;
  recordedVideo.load();

  downloadBtn.href = recordedBlobUrl;
  downloadBtn.download = fileName;
  downloadBtn.classList.remove("disabled");

  openVideoBtn.disabled = false;
  openVideoBtn.textContent = "Simpan/Share";

  setTimeout(() => {
    recordedVideo.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 300);
}

function pauseOrResumeRecording() {
  if (!mediaRecorder) return;

  if (mediaRecorder.state === "recording") {
    mediaRecorder.pause();
    pauseRecordBtn.textContent = "Resume";
    updateStatus("Paused", "paused");
    stopTimer();
  } else if (mediaRecorder.state === "paused") {
    mediaRecorder.resume();
    pauseRecordBtn.textContent = "Pause";
    updateStatus("Recording", "recording");
    startTimer();
  }
}

function stopRecording() {
  if (!mediaRecorder) return;

  if (mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }

  startRecordBtn.disabled = false;
  pauseRecordBtn.disabled = true;
  stopRecordBtn.disabled = true;
  startCameraBtn.disabled = false;
  pauseRecordBtn.textContent = "Pause";

  updateStatus("Processing...", "paused");
  stopTimer();

  setTimeout(() => {
    updateStatus("Stopped", "stopped");
  }, 1000);
}

async function openRecordedVideo() {
  if (!recordedFile && !recordedBlobUrl) {
    alert("Belum ada video hasil rekaman.");
    return;
  }

  try {
    if (
      recordedFile &&
      navigator.canShare &&
      navigator.canShare({ files: [recordedFile] })
    ) {
      await navigator.share({
        files: [recordedFile],
        title: "Hasil Rekaman Video",
        text: "Video hasil rekaman dari Pro Video Recorder"
      });
      return;
    }
  } catch (error) {
    if (error.name === "AbortError") return;
    console.warn("Share file gagal:", error);
  }

  try {
    if (recordedBlobUrl) {
      const tempLink = document.createElement("a");
      tempLink.href = recordedBlobUrl;
      tempLink.download = recordedFile ? recordedFile.name : createFileName();
      tempLink.style.display = "none";
      document.body.appendChild(tempLink);
      tempLink.click();
      document.body.removeChild(tempLink);
      return;
    }
  } catch (error) {
    console.warn("Download otomatis gagal:", error);
  }

  alert("Video sudah dibuat, tetapi browser HP membatasi penyimpanan otomatis.");
}

function clearOldRecordingUrl() {
  if (recordedBlobUrl) {
    URL.revokeObjectURL(recordedBlobUrl);
    recordedBlobUrl = null;
  }

  recordedFile = null;

  recordedVideo.removeAttribute("src");
  recordedVideo.load();

  downloadBtn.removeAttribute("href");
  downloadBtn.classList.add("disabled");

  openVideoBtn.disabled = true;
  openVideoBtn.textContent = "Simpan/Share";
}

function createFileName(type = "") {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const date = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  const second = String(now.getSeconds()).padStart(2, "0");

  const mimeType = type || mediaRecorder?.mimeType || "";
  const extension = mimeType.includes("mp4") ? "mp4" : "webm";

  return `recording-mirror-${year}${month}${date}-${hour}${minute}${second}.${extension}`;
}

function startTimer() {
  if (timerInterval) return;

  timerInterval = setInterval(() => {
    recordingSeconds++;
    recordTimer.textContent = formatTime(recordingSeconds);
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function resetTimer() {
  recordingSeconds = 0;
  recordTimer.textContent = "00:00";
}

function formatTime(seconds) {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;

  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function updateStatus(text, className) {
  recordStatus.textContent = text;
  recordStatus.className = `status ${className}`;
}

function applyPromptText() {
  const text = promptInput.value.trim();

  prompterText.textContent = text.length === 0 ? "Teks prompt masih kosong..." : text;

  updatePromptDirectionStyle();
  resetPromptScroll();
}

function togglePrompt() {
  if (prompterBox.style.display === "none") {
    prompterBox.style.display = "block";
    togglePromptBtn.textContent = "Hide Prompt";
  } else {
    prompterBox.style.display = "none";
    togglePromptBtn.textContent = "Show Prompt";
  }
}

function playPrompt() {
  if (promptPlaying) return;

  promptPlaying = true;
  lastAnimationTime = null;
  promptAnimationId = requestAnimationFrame(animatePrompt);
}

function pausePrompt() {
  promptPlaying = false;

  if (promptAnimationId) {
    cancelAnimationFrame(promptAnimationId);
    promptAnimationId = null;
  }
}

function resetPromptScroll() {
  pausePrompt();

  const direction = directionSelect.value;

  if (direction === "up") promptOffset = prompterBox.clientHeight;
  if (direction === "down") promptOffset = -prompterText.scrollHeight;
  if (direction === "left") promptOffset = prompterBox.clientWidth;
  if (direction === "right") promptOffset = -prompterText.scrollWidth;

  updatePromptTransform();
}

function animatePrompt(timestamp) {
  if (!promptPlaying) return;

  if (!lastAnimationTime) {
    lastAnimationTime = timestamp;
  }

  const deltaTime = (timestamp - lastAnimationTime) / 1000;
  lastAnimationTime = timestamp;

  const speed = Number(speedRange.value);
  const direction = directionSelect.value;
  const move = speed * deltaTime;

  if (direction === "up" || direction === "left") promptOffset -= move;
  if (direction === "down" || direction === "right") promptOffset += move;

  loopPromptIfNeeded();
  updatePromptTransform();

  promptAnimationId = requestAnimationFrame(animatePrompt);
}

function updatePromptTransform() {
  const direction = directionSelect.value;

  if (direction === "up" || direction === "down") {
    prompterText.style.transform = `translateY(${promptOffset}px)`;
  }

  if (direction === "left" || direction === "right") {
    prompterText.style.transform = `translateX(${promptOffset}px)`;
  }
}

function loopPromptIfNeeded() {
  const direction = directionSelect.value;

  if (direction === "up" && promptOffset < -prompterText.scrollHeight) {
    promptOffset = prompterBox.clientHeight;
  }

  if (direction === "down" && promptOffset > prompterBox.clientHeight) {
    promptOffset = -prompterText.scrollHeight;
  }

  if (direction === "left" && promptOffset < -prompterText.scrollWidth) {
    promptOffset = prompterBox.clientWidth;
  }

  if (direction === "right" && promptOffset > prompterBox.clientWidth) {
    promptOffset = -prompterText.scrollWidth;
  }
}

function updatePromptDirectionStyle() {
  const direction = directionSelect.value;

  if (direction === "left" || direction === "right") {
    prompterText.style.whiteSpace = "pre";
    prompterText.style.width = "max-content";
    prompterText.style.minWidth = "100%";
  } else {
    prompterText.style.whiteSpace = "pre-wrap";
    prompterText.style.width = "100%";
    prompterText.style.minWidth = "0";
  }

  prompterText.style.willChange = "transform";
}

function updatePromptStyle() {
  const speed = speedRange.value;
  const fontSize = fontSizeRange.value;
  const padding = paddingRange.value;
  const boxWidth = boxWidthRange.value;
  const boxHeight = boxHeightRange.value;
  const opacity = opacityRange.value;
  const textColor = textColorInput.value;
  const bgColor = bgColorInput.value;

  speedValue.textContent = speed;
  fontSizeValue.textContent = fontSize;
  paddingValue.textContent = padding;
  boxWidthValue.textContent = boxWidth;
  boxHeightValue.textContent = boxHeight;
  opacityValue.textContent = opacity;

  prompterText.style.fontSize = `${fontSize}px`;
  prompterText.style.padding = `${padding}px`;
  prompterText.style.color = textColor;

  if (!document.body.classList.contains("focus-mode")) {
    prompterBox.style.width = `${boxWidth}px`;
    prompterBox.style.height = `${boxHeight}px`;
  }

  prompterBox.style.backgroundColor = hexToRgba(bgColor, opacity / 100);

  updatePromptDirectionStyle();
  keepPromptInsideVideo();
}

function hexToRgba(hex, opacity) {
  const cleanHex = hex.replace("#", "");

  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

prompterBox.addEventListener("pointerdown", function (event) {
  if (document.body.classList.contains("focus-mode")) return;
  if (event.pointerType === "touch") return;

  isDragging = true;

  const boxRect = prompterBox.getBoundingClientRect();

  dragOffsetX = event.clientX - boxRect.left;
  dragOffsetY = event.clientY - boxRect.top;

  prompterBox.setPointerCapture(event.pointerId);
});

prompterBox.addEventListener("pointermove", function (event) {
  if (!isDragging) return;

  const wrapperRect = videoWrapper.getBoundingClientRect();

  let newLeft = event.clientX - wrapperRect.left - dragOffsetX;
  let newTop = event.clientY - wrapperRect.top - dragOffsetY;

  const maxLeft = videoWrapper.clientWidth - prompterBox.offsetWidth;
  const maxTop = videoWrapper.clientHeight - prompterBox.offsetHeight;

  newLeft = Math.max(0, Math.min(newLeft, maxLeft));
  newTop = Math.max(0, Math.min(newTop, maxTop));

  prompterBox.style.left = `${newLeft}px`;
  prompterBox.style.top = `${newTop}px`;
});

prompterBox.addEventListener("pointerup", function () {
  isDragging = false;
});

prompterBox.addEventListener("pointercancel", function () {
  isDragging = false;
});

prompterBox.addEventListener("touchstart", function (event) {
  if (event.touches.length !== 1) return;

  touchStartY = event.touches[0].clientY;
  touchStartX = event.touches[0].clientX;
}, { passive: true });

prompterBox.addEventListener("touchmove", function (event) {
  if (event.touches.length !== 1) return;

  const currentY = event.touches[0].clientY;
  const currentX = event.touches[0].clientX;

  const deltaY = currentY - touchStartY;
  const deltaX = currentX - touchStartX;

  const direction = directionSelect.value;

  if (direction === "up" || direction === "down") promptOffset += deltaY;
  if (direction === "left" || direction === "right") promptOffset += deltaX;

  touchStartY = currentY;
  touchStartX = currentX;

  updatePromptTransform();
}, { passive: true });

function keepPromptInsideVideo() {
  if (document.body.classList.contains("focus-mode")) return;

  const maxLeft = videoWrapper.clientWidth - prompterBox.offsetWidth;
  const maxTop = videoWrapper.clientHeight - prompterBox.offsetHeight;

  const currentLeft = parseInt(prompterBox.style.left || 70);
  const currentTop = parseInt(prompterBox.style.top || 70);

  prompterBox.style.left = `${Math.max(0, Math.min(currentLeft, Math.max(maxLeft, 0)))}px`;
  prompterBox.style.top = `${Math.max(0, Math.min(currentTop, Math.max(maxTop, 0)))}px`;
}

function toggleFocusMode() {
  document.body.classList.toggle("focus-mode");

  if (document.body.classList.contains("focus-mode")) {
    focusModeBtn.textContent = "Keluar Mode HP";

    setTimeout(() => {
      resetPromptScroll();
    }, 150);

  } else {
    focusModeBtn.textContent = "Mode HP";
    updatePromptStyle();
    keepPromptInsideVideo();

    setTimeout(() => {
      resetPromptScroll();
    }, 150);
  }
}

startCameraBtn.addEventListener("click", startCamera);
focusModeBtn.addEventListener("click", toggleFocusMode);

startRecordBtn.addEventListener("click", startRecording);
pauseRecordBtn.addEventListener("click", pauseOrResumeRecording);
stopRecordBtn.addEventListener("click", stopRecording);
openVideoBtn.addEventListener("click", openRecordedVideo);

cameraSelect.addEventListener("change", function () {
  if (mediaStream) startCamera();
});

micSelect.addEventListener("change", function () {
  if (mediaStream) startCamera();
});

applyPromptBtn.addEventListener("click", applyPromptText);
togglePromptBtn.addEventListener("click", togglePrompt);

playPromptBtn.addEventListener("click", playPrompt);
pausePromptBtn.addEventListener("click", pausePrompt);
resetPromptBtn.addEventListener("click", resetPromptScroll);

playPromptMobileBtn.addEventListener("click", playPrompt);
pausePromptMobileBtn.addEventListener("click", pausePrompt);
resetPromptMobileBtn.addEventListener("click", resetPromptScroll);

directionSelect.addEventListener("change", function () {
  updatePromptDirectionStyle();
  resetPromptScroll();
});

speedRange.addEventListener("input", updatePromptStyle);
fontSizeRange.addEventListener("input", updatePromptStyle);
paddingRange.addEventListener("input", updatePromptStyle);
boxWidthRange.addEventListener("input", updatePromptStyle);
boxHeightRange.addEventListener("input", updatePromptStyle);
opacityRange.addEventListener("input", updatePromptStyle);
textColorInput.addEventListener("input", updatePromptStyle);
bgColorInput.addEventListener("input", updatePromptStyle);

window.addEventListener("resize", keepPromptInsideVideo);

window.addEventListener("beforeunload", function () {
  stopCurrentStream();
  clearOldRecordingUrl();
});

promptInput.value =
`Assalamu'alaikum warahmatullahi wabarakatuh.

Pada video ini saya akan memaparkan hasil presentasi saya secara singkat dan jelas.

Teks ini hanya tampil sebagai bantuan membaca di layar, tetapi tidak akan ikut masuk ke dalam hasil video rekaman.

Hasil video rekaman dibuat mirror agar tampilannya sama seperti preview kamera.

Jika menggunakan handphone, tekan tombol Mode HP agar tampilan kamera menjadi lebih luas dan teks prompt lebih nyaman dibaca.

Promptext bisa digerakkan otomatis dengan tombol Play Text, dihentikan dengan Pause Text, dan dikembalikan ke awal dengan Reset Text.

Untuk teks kecil, gunakan ukuran 8px sampai 18px dan kecepatan 1 sampai 25 agar geraknya lambat dan nyaman dibaca.`;

applyPromptText();
updatePromptDirectionStyle();
updatePromptStyle();
loadDevices();