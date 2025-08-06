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
const doodleList = document.getElementById('doodleList');

// 加载简笔画素材
import { doodles } from './assets.js';

// 存储已放置的简笔画
let placedDoodles = [];

// 渲染简笔画选择区
doodles.forEach((item, idx) => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = item.svg;
    const svg = wrapper.firstElementChild;
    svg.setAttribute('draggable', 'true');
    svg.style.width = '60px';
    svg.style.height = '60px';
    svg.addEventListener('dragstart', (e) => {
        // 兼容ESM环境，使用text/plain类型
        e.dataTransfer.setData('text/plain', idx);
    });
    doodleList.appendChild(svg);
});

// 画布拖放事件
canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
});
canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const idx = parseInt(e.dataTransfer.getData('text/plain'));
    if (!isNaN(idx) && doodles[idx]) {
        // 计算放置位置（相对于canvas）
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (canvas.width / rect.width);
        const y = (e.clientY - rect.top) * (canvas.height / rect.height);
        placedDoodles.push({
            idx,
            x, y,
            color: '#fff',
            scale: 1
        });
        drawAllDoodles();
    }
});

// 绘制所有已放置的简笔画
function drawAllDoodles() {
    // 先重绘画布内容
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // 画所有简笔画
    placedDoodles.forEach(d => {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = doodles[d.idx].svg;
        const svg = wrapper.firstElementChild;
        // 替换主色
        svg.querySelectorAll('[fill="#fff"]').forEach(el => {
            el.setAttribute('fill', d.color);
        });
        // 用canvg渲染SVG到canvas
        if (window.canvg) {
            const v = window.canvg.Canvg.fromString(ctx, svg.outerHTML);
            v.render({ ignoreClear: true, offsetX: d.x-40, offsetY: d.y-40 });
        }
    });
}

// 点击简笔画上色
canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    // 判断是否点中某个简笔画
    for (let i = placedDoodles.length - 1; i >= 0; i--) {
        const d = placedDoodles[i];
        if (Math.abs(x - d.x) < 40 && Math.abs(y - d.y) < 40) {
            d.color = penColor;
            drawAllDoodles();
            break;
        }
    }
});

// 加载 canvg 库（SVG 渲染到 canvas）
const canvgScript = document.createElement('script');
canvgScript.src = 'https://cdn.jsdelivr.net/npm/canvg@4.0.1/lib/umd.min.js';
document.body.appendChild(canvgScript);

// 设置画布尺寸
canvas.width = 640;
canvas.height = 480;

// 绘图状态
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let penColor = colorInput.value;
let penSize = sizeInput.value;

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
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7
});

// 多帧判断绘画状态，减少误触发
let drawFrameCount = 0;
let stopFrameCount = 0;
const DRAW_FRAMES = 3; // 连续3帧才切换状态

hands.onResults((results) => {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const hand = results.multiHandLandmarks[0];
        const indexFinger = hand[8]; // 食指指尖
        // 将坐标转换为画布坐标
        const x = (1 - indexFinger.x) * canvas.width;
        const y = indexFinger.y * canvas.height;
        // 检查食指和拇指的距离来判断是否绘图
        const thumb = hand[4]; // 拇指指尖
        const thumbX = (1 - thumb.x) * canvas.width;
        const distance = Math.sqrt(
            Math.pow((thumbX - x), 2) +
            Math.pow((thumb.y - indexFinger.y) * canvas.height, 2)
        );
        // 阈值更贴合手指
        const drawingThreshold = 40;
        if (distance < drawingThreshold) {
            drawFrameCount++;
            stopFrameCount = 0;
            if (drawFrameCount >= DRAW_FRAMES && !isDrawing) {
                isDrawing = true;
                lastX = x;
                lastY = y;
                showMessage('开始绘图 - 食指和拇指靠近');
            } else if (isDrawing) {
                drawLine(lastX, lastY, x, y);
                lastX = x;
                lastY = y;
            }
        } else {
            stopFrameCount++;
            drawFrameCount = 0;
            if (stopFrameCount >= DRAW_FRAMES && isDrawing) {
                isDrawing = false;
                showMessage('停止绘图 - 食指和拇指分开');
            }
        }
        // 在 canvas 上显示手部追踪点
        // drawConnectors(ctx, hand, HAND_CONNECTIONS, {color: '#00FF00', lineWidth: 5});
        // drawLandmarks(ctx, hand, {color: '#FF0000', lineWidth: 2});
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
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penSize;
    ctx.lineCap = 'round';
    ctx.stroke();
}

// 清除画布
clearButton.addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    showMessage('画布已清除');
});

// 初始化应用
// 画笔颜色选择
colorInput.addEventListener('input', (e) => {
    penColor = e.target.value;
});
// 画笔粗细选择
sizeInput.addEventListener('input', (e) => {
    penSize = e.target.value;
});

initializeCamera().catch(error => {
    console.error('应用初始化失败:', error);
});