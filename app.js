import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3";

const video = document.getElementById("webcam");
const leftPupil = document.getElementById("left-pupil");
const rightPupil = document.getElementById("right-pupil");
const leftEyeContainer = document.getElementById("left-eye-container");
const rightEyeContainer = document.getElementById("right-eye-container");
const statusText = document.getElementById("status");

let faceLandmarker;
let lastVideoTime = -1;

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
            // TURNED ON BLENDSHAPES FOR EXPRESSIONS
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
    
    if (lastVideoTime !== video.currentTime) {
        lastVideoTime = video.currentTime;
        
        const results = faceLandmarker.detectForVideo(video, startTimeMs);
        
        // FEATURE A: PUPIL TRACKING
        if (results.faceLandmarks.length > 0) {
            const landmarks = results.faceLandmarks[0];
            const nose = landmarks[1]; 
            
            const moveX = (0.5 - nose.x) * 100; 
            const moveY = (nose.y - 0.5) * 100;
            
            leftPupil.style.transform = `translate(${moveX}px, ${moveY}px)`;
            rightPupil.style.transform = `translate(${moveX}px, ${moveY}px)`;
        }

        // FEATURE B: BLINK DETECTION
        if (results.faceBlendshapes && results.faceBlendshapes.length > 0) {
            const blendshapes = results.faceBlendshapes[0].categories;
            
            // Find the specific blink scores (0.0 means open, 1.0 means fully closed)
            const blinkLeftScore = blendshapes.find(b => b.categoryName === 'eyeBlinkLeft').score;
            const blinkRightScore = blendshapes.find(b => b.categoryName === 'eyeBlinkRight').score;
            
            // Map the score to a CSS Scale value. 
            // We subtract the score from 1 so when the eye is closed (score=1), the scale is 0.
            // We use Math.max(0.1) so the eye doesn't completely disappear when closed.
            // We swap left and right because the camera acts like a mirror!
            const screenLeftEyeScale = Math.max(0.1, 1 - blinkRightScore);
            const screenRightEyeScale = Math.max(0.1, 1 - blinkLeftScore);

            // Apply the squash effect to the outer eye containers
            leftEyeContainer.style.transform = `scaleY(${screenLeftEyeScale})`;
            rightEyeContainer.style.transform = `scaleY(${screenRightEyeScale})`;
        }
    }
    
    window.requestAnimationFrame(trackFace);
}

// Start the whole application
setupMediaPipe();