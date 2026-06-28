// Import MediaPipe directly from the CDN
import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3";

const video = document.getElementById("webcam");
const leftPupil = document.getElementById("left-pupil");
const rightPupil = document.getElementById("right-pupil");
const leftEyeContainer = document.getElementById("left-eye-container");
const rightEyeContainer = document.getElementById("right-eye-container");
const statusText = document.getElementById("status");

let faceLandmarker;
let lastVideoTime = -1;

// --- SMOOTHING VARIABLES (LERP) ---
// Target values (Where the AI says you are)
let targetX = 0, targetY = 0;
let targetScaleL = 1, targetScaleR = 1;

// Current values (Where the eyes actually are on screen)
let currentX = 0, currentY = 0;
let currentScaleL = 1, currentScaleR = 1;

// How fast the eyes catch up to the target (0.01 to 1.0)
// 0.15 is the sweet spot for removing wobble but keeping it responsive
const smoothSpeed = 0.15; 

// 1. Initialize MediaPipe
async function setupMediaPipe() {
    try {
        statusText.innerText = "Loading AI models...";
        
        const filesetResolver = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        
        faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
            baseOptions: {
                modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
                delegate: "GPU" 
            },
            outputFaceBlendshapes: true, 
            runningMode: "VIDEO",
            numFaces: 1 
        });
        
        startCamera();
    } catch (error) {
        statusText.innerText = "Error loading AI: " + error.message;
        console.error(error);
    }
}

// 2. Start the Camera
async function startCamera() {
    try {
        statusText.innerText = "Requesting camera permission...";
        
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: "user" } 
        });
        
        video.srcObject = stream;
        video.addEventListener("loadeddata", () => {
            statusText.innerText = "Camera active! Tracking face...";
            setTimeout(() => { statusText.style.display = 'none'; }, 2000);
            trackFace();
        });
        
    } catch (err) {
        statusText.innerText = "Camera access denied. Are you using Live Server (127.0.0.1)?";
        console.error("Camera access denied or unavailable.", err);
    }
}

// 3. The Tracking Loop
async function trackFace() {
    let startTimeMs = performance.now();
    
    // Only run the heavy AI math if there is a new frame from the webcam
    if (lastVideoTime !== video.currentTime) {
        lastVideoTime = video.currentTime;
        
        const results = faceLandmarker.detectForVideo(video, startTimeMs);

        if (results.faceLandmarks && results.faceLandmarks.length > 0) {
            // SET PUPIL TARGETS
            const landmarks = results.faceLandmarks[0];
            const nose = landmarks[1]; 
            
            targetX = (0.5 - nose.x) * 100; 
            targetY = (nose.y - 0.5) * 100;
        }

        if (results.faceBlendshapes && results.faceBlendshapes.length > 0) {
            // SET BLINK TARGETS
            const blendshapes = results.faceBlendshapes[0].categories;
            const blinkLeftScore = blendshapes.find(b => b.categoryName === 'eyeBlinkLeft').score;
            const blinkRightScore = blendshapes.find(b => b.categoryName === 'eyeBlinkRight').score;
            
            targetScaleL = Math.max(0.1, 1 - blinkRightScore);
            targetScaleR = Math.max(0.1, 1 - blinkLeftScore);
        } else {
            // Reset if no face is seen
            targetScaleL = 1;
            targetScaleR = 1;
            targetX = 0;
            targetY = 0;
        }
    }
    
    // --- LERP MATH: Smoothly glide current position towards target position ---
    // This runs constantly at 60fps, even if the camera is slower
    currentX += (targetX - currentX) * smoothSpeed;
    currentY += (targetY - currentY) * smoothSpeed;
    currentScaleL += (targetScaleL - currentScaleL) * smoothSpeed;
    currentScaleR += (targetScaleR - currentScaleR) * smoothSpeed;

    // --- APPLY DOM UPDATES ---
    leftEyeContainer.style.transform = `scaleY(${currentScaleL})`;
    rightEyeContainer.style.transform = `scaleY(${currentScaleR})`;

    leftPupil.style.transform = `translate(${currentX}px, ${currentY}px) scaleY(${1 / currentScaleL})`;
    rightPupil.style.transform = `translate(${currentX}px, ${currentY}px) scaleY(${1 / currentScaleR})`;

    window.requestAnimationFrame(trackFace);
}

// Start the whole application
setupMediaPipe();