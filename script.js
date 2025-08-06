import { Hands } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';

// 获取 DOM 元素
const video = document.getElementById('video');
const canvas = document.getElementById('drawingCanvas');
const ctx = canvas.getContext('2d');
const colorInput = document.getElementById('colorInput');
const sizeInput = document.getElementById('sizeInput');
const clearButton = document.getElementById('clearButton');

// 设置画布尺寸
canvas.width = 640;
canvas.height = 480;

// 绘图状态
let isDrawing = false;
let lastX = 0;
let lastY = 0;

// 显示状态信息
function showMessage(text, isError = false) {
    let message = document.querySelector('.status-message');
    if (!message) {
        message = document.createElement('div');
        message.className = 'status-message';
        message.style.cssText = 'padding: 10px; text-align: center; margin-bottom: 10px; font-weight: bold;';
        canvas.parentElement.insertBefore(message, canvas);
    }
    message.textContent = text;
    message.style.background = isError ? '#ff4444' : '#4CAF50';
    message.style.color = 'white';
}

// 初始化手部追踪
const hands = new Hands({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
    }
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

// 处理手部追踪结果
hands.onResults((results) => {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const hand = results.multiHandLandmarks[0];
        const indexFinger = hand[8]; // 食指指尖
        
        // 将坐标转换为画布坐标
        const x = indexFinger.x * canvas.width;
        const y = indexFinger.y * canvas.height;
        
        // 检查食指和拇指的距离来判断是否绘图
        const thumb = hand[4]; // 拇指指尖
        const distance = Math.sqrt(
            Math.pow((thumb.x - indexFinger.x) * canvas.width, 2) +
            Math.pow((thumb.y - indexFinger.y) * canvas.height, 2)
        );
        
        // 如果食指和拇指距离小于阈值，开始绘图
        const drawingThreshold = 50;
        if (distance < drawingThreshold) {
            if (!isDrawing) {
                isDrawing = true;
                lastX = x;
                lastY = y;
                showMessage('开始绘图 - 食指和拇指靠近');
            } else {
                drawLine(lastX, lastY, x, y);
                lastX = x;
                lastY = y;
            }
        } else {
            if (isDrawing) {
                showMessage('停止绘图 - 食指和拇指分开');
            }
            isDrawing = false;
        }

        // 在视频上显示手部追踪点
        const videoCtx = video.getContext('2d');
        // Assuming HAND_CONNECTIONS is defined elsewhere or needs to be imported
        // For now, I'll comment out the drawing on the video element as it's not directly in the canvas context
        // drawConnectors(videoCtx, hand, HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 5});
        // drawLandmarks(videoCtx, hand, {color: '#FF0000', lineWidth: 2});
    }
});

// 初始化摄像头
async function initializeCamera() {
    try {
        showMessage('正在初始化摄像头...');
        
        // 先测试摄像头权限
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach(track => track.stop()); // 停止测试流
        
        const camera = new Camera(video, {
            onFrame: async () => {
                await hands.send({ image: video });
            },
            width: 640,
            height: 480
        });
        
        await camera.start();
        showMessage('摄像头已准备就绪！请将手掌对准摄像头');
    } catch (error) {
        console.error('摄像头初始化失败:', error);
        let errorMessage = '摄像头访问失败！';
        if (error.name === 'NotAllowedError') {
            errorMessage = '请允许浏览器访问摄像头，然后刷新页面重试。';
        } else if (error.name === 'NotFoundError') {
            errorMessage = '未检测到摄像头设备，请确保摄像头已连接。';
        }
        showMessage(errorMessage, true);
        throw error;
    }
}

// 绘制线条函数
function drawLine(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = colorInput.value;
    ctx.lineWidth = sizeInput.value;
    ctx.lineCap = 'round';
    ctx.stroke();
}

// 清除画布
clearButton.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    showMessage('画布已清除');
});

// 初始化应用
initializeCamera().catch(error => {
    console.error('应用初始化失败:', error);
}); 