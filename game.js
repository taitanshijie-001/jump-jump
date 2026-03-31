// 跳一跳游戏 - Jump Jump (商业游戏级增强版)
class JumpJump {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Calculate initial scale
        this.calculateScale();
        
        // 设置画布大小
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        // Also add a direct resize event for scale calculation
        window.addEventListener('resize', () => this.calculateScale());
        
        // 游戏状态
        this.state = 'start'; // start, playing, charging, jumping, gameover
        this.score = 0;
        this.bestScore = parseInt(localStorage.getItem('jumpJumpBest') || '0');
        this.totalJumps = 0;
        this.perfectLands = 0;
        document.getElementById('bestScore').textContent = this.bestScore;
        
        // 游戏对象
        this.player = null;
        this.platforms = [];
        this.currentPlatform = 0;
        
        // 蓄力
        this.power = 0;
        this.maxPower = 100;
        this.charging = false;
        this.chargeDirection = 1;
        this.chargeSpeed = 0.588; // 减慢蓄力速度60%（总共降低30%）
        
        // 相机
        this.camera = { x: 0, y: 0 };
        
        // 粒子
        this.particles = [];
        this.confettiParticles = [];
        
        // 道具
        this.props = [];
        
        // 颜色
        this.platformColors = [
            '#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181',
            '#aa96da', '#fcbad3', '#a8d8ea', '#dcedc1', '#ffd3b6'
        ];
        
        // 皮肤系统 - 使用默认皮肤
        this.currentSkin = { id: 'default', name: '默认', color: '#2d3436', eyes: '#ffffff' };
        
        // 音效系统
        this.audioContext = null;
        this.soundEnabled = true; // 恢复默认值
        this.musicEnabled = true; // 恢复默认值
        this.backgroundMusic = null;
        
        // 清除本地存储中的设置
        localStorage.removeItem('jumpJumpSound');
        localStorage.removeItem('jumpJumpMusic');
        localStorage.removeItem('jumpJumpSkin');
        this.initAudio();
        
        // 特效
        this.effects = {
            perfect: false,
            perfectTimer: 0
        };
        
        // 初始化
        this.setupInput();
        this.setupUI();
        
        this.loop();
    }
    
    initAudio() {
        // 创建音频上下文
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log('音频不支持');
        }
    }
    
    // 播放背景音乐
    playBackgroundMusic() {
        if (!this.musicEnabled || !this.audioContext) return;
        
        try {
            // 创建主振荡器（旋律）- 欢快风格
            const melodyOsc = this.audioContext.createOscillator();
            const melodyGain = this.audioContext.createGain();
            
            // 创建节奏振荡器（打击乐效果）
            const rhythmOsc = this.audioContext.createOscillator();
            const rhythmGain = this.audioContext.createGain();
            
            // 连接到目的地
            melodyOsc.connect(melodyGain);
            rhythmOsc.connect(rhythmGain);
            melodyGain.connect(this.audioContext.destination);
            rhythmGain.connect(this.audioContext.destination);
            
            // 设置音色 - 方波更明亮，适合欢快风格
            melodyOsc.type = 'square'; // 方波，更明亮
            rhythmOsc.type = 'triangle'; // 三角波，模拟打击乐
            
            // 设置音量 - 降低一半
            melodyGain.gain.setValueAtTime(0.025, this.audioContext.currentTime);
            rhythmGain.gain.setValueAtTime(0.015, this.audioContext.currentTime);
            
            // 欢快旋律：C4 -> E4 -> G4 -> C5 -> G4 -> E4 -> C4 -> G3
            const melodyNotes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63, 261.63, 196.00];
            const duration = 0.3; // 每个音符的持续时间，更欢快
            
            // 设置旋律
            for (let i = 0; i < melodyNotes.length; i++) {
                melodyOsc.frequency.setValueAtTime(melodyNotes[i], this.audioContext.currentTime + i * duration);
            }
            
            // 设置节奏（每拍一个音）
            const rhythmTimes = [0, 0.6, 1.2, 1.8, 2.4];
            const rhythmFreq = 110.00; // 低音节奏
            for (let i = 0; i < rhythmTimes.length; i++) {
                rhythmOsc.frequency.setValueAtTime(rhythmFreq, this.audioContext.currentTime + rhythmTimes[i]);
                // 短音效果
                rhythmGain.gain.setValueAtTime(0.015, this.audioContext.currentTime + rhythmTimes[i]);
                rhythmGain.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + rhythmTimes[i] + 0.1);
            }
            
            // 开始播放
            melodyOsc.start(this.audioContext.currentTime);
            rhythmOsc.start(this.audioContext.currentTime);
            
            // 停止播放
            const totalDuration = melodyNotes.length * duration;
            melodyOsc.stop(this.audioContext.currentTime + totalDuration);
            rhythmOsc.stop(this.audioContext.currentTime + totalDuration);
            
            // 循环播放，确保持续播放
            setTimeout(() => {
                if (this.musicEnabled && (this.state === 'playing' || this.state === 'charging')) {
                    this.playBackgroundMusic();
                }
            }, totalDuration * 1000);
        } catch (e) {
            console.log('背景音乐播放失败:', e);
        }
    }
    
    // 停止背景音乐
    stopBackgroundMusic() {
        // 由于我们使用的是临时振荡器，不需要显式停止
        // 它们会在设定的时间自动停止
    }
    
    // 播放蓄力音效
    playChargeSound(power) {
        if (!this.soundEnabled || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // 根据蓄力程度改变音调
        const frequency = 200 + (power / this.maxPower) * 400;
        oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.1);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.1);
    }
    
    // 播放起跳音效
    playJumpSound() {
        if (!this.soundEnabled || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(400, this.audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(800, this.audioContext.currentTime + 0.15);
        oscillator.type = 'square';
        
        gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.15);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.15);
    }
    
    // 播放落地音效
    playLandSound(impact) {
        if (!this.soundEnabled || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // 根据撞击力度改变音效
        const frequency = 100 + impact * 2;
        oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
        oscillator.type = 'triangle';
        
        const volume = Math.min(0.3, 0.1 + impact / 100);
        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.2);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.2);
    }
    
    // 播放完美着陆音效
    playPerfectSound() {
        if (!this.soundEnabled || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(1200, this.audioContext.currentTime + 0.3);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.3);
    }
    
    // 播放收集道具音效
    playCollectSound(type) {
        if (!this.soundEnabled || !this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // 根据道具类型设置不同的音效
        let frequency = 800;
        let duration = 0.2;
        
        switch (type) {
            case 'coin':
                frequency = 800;
                break;
            case 'diamond':
                frequency = 1000;
                break;
            case 'crown':
                frequency = 1200;
                duration = 0.3;
                break;
            case 'bomb':
                // 炸弹使用爆炸音效，在playBombSound中处理
                this.playBombSound();
                return;
        }
        
        oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, this.audioContext.currentTime + duration);
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.2, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    }
    
    // 播放炸弹爆炸音效
    playBombSound() {
        if (!this.soundEnabled || !this.audioContext) return;
        
        // 创建主爆炸声
        const bufferSize = this.audioContext.sampleRate * 0.3; // 0.3秒
        const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
        const data = buffer.getChannelData(0);
        
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.08));
        }
        
        const noise = this.audioContext.createBufferSource();
        noise.buffer = buffer;
        
        // 创建爆炸声的音调变化
        const toneOsc = this.audioContext.createOscillator();
        toneOsc.type = 'sawtooth';
        toneOsc.frequency.setValueAtTime(400, this.audioContext.currentTime);
        toneOsc.frequency.exponentialRampToValueAtTime(50, this.audioContext.currentTime + 0.3);
        
        const gainNode = this.audioContext.createGain();
        gainNode.gain.setValueAtTime(0.6, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        // 添加滤波器
        const filter = this.audioContext.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, this.audioContext.currentTime);
        filter.frequency.exponentialRampToValueAtTime(100, this.audioContext.currentTime + 0.3);
        
        // 连接音频节点
        noise.connect(filter);
        toneOsc.connect(gainNode);
        filter.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        // 播放音效
        noise.start(this.audioContext.currentTime);
        toneOsc.start(this.audioContext.currentTime);
        toneOsc.stop(this.audioContext.currentTime + 0.3);
    }
    
    // 创建收集道具特效
    createCollectParticles(x, y, color) {
        for (let i = 0; i < 15; i++) {
            this.particles.push(new Particle(x, y, color, 50));
        }
    }
    
    resizeCanvas() {
        // Calculate responsive scale based on viewport size
        this.calculateScale();
        
        // Set a fixed canvas size that will be scaled by CSS
        this.canvas.width = 800;
        this.canvas.height = 600;
    }
    
    // Calculate responsive scale based on viewport size
    calculateScale() {
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        
        // Base scale on the smaller dimension to maintain aspect ratio
        const scaleX = viewportWidth / 1000; // Adjusted base width for better scaling
        const scaleY = viewportHeight / 700; // Adjusted base height for better scaling
        
        // Calculate final scale (use the smaller of the two to ensure everything fits)
        let scale = Math.min(scaleX, scaleY);
        
        // Increase scale by 30% as requested
        scale *= 1.3;
        
        // Limit scale to reasonable range (adjusted for 30% increase)
        scale = Math.max(0.65, Math.min(1.56, scale));
        
        // Update CSS variable
        document.documentElement.style.setProperty('--scale', scale);
    }
    
    setupInput() {
        // 鼠标事件
        this.canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.startCharge(e);
        });
        this.canvas.addEventListener('mouseup', (e) => {
            e.preventDefault();
            this.jump(e);
        });
        this.canvas.addEventListener('mouseleave', (e) => {
            e.preventDefault();
            this.jump(e);
        });
        
        // 触摸事件
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.startCharge(e);
        }, { passive: false });
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.jump(e);
        }, { passive: false });
        
        // 键盘事件（用于电脑测试）
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && !this.charging && this.state === 'playing') {
                e.preventDefault();
                this.startCharge(e);
            }
        });
        document.addEventListener('keyup', (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                this.jump(e);
            }
        });
    }
    
    setupUI() {
        document.getElementById('startBtn').addEventListener('click', () => {
            // 启动音频上下文（需要用户交互）
            if (this.audioContext && this.audioContext.state === 'suspended') {
                this.audioContext.resume();
            }
            this.startGame();
        });
        
        document.getElementById('restartBtn').addEventListener('click', () => {
            this.startGame();
        });
        

        

        
        // 再玩一次按钮
        const playAgainBtn = document.getElementById('playAgainBtn');
        if (playAgainBtn) {
            playAgainBtn.addEventListener('click', () => {
                this.startGame();
            });
        }
        
        // 分享成绩按钮
        const shareBtn = document.getElementById('shareBtn');
        const shareModal = document.getElementById('shareModal');
        const closeShare = document.getElementById('closeShare');
        const copyLink = document.getElementById('copyLink');
        const copyImage = document.getElementById('copyImage');
        
        if (shareBtn && shareModal && closeShare) {
            shareBtn.addEventListener('click', () => {
                // 填充分享内容
                const shareScoreElement = document.getElementById('shareScore');
                if (shareScoreElement) {
                    shareScoreElement.textContent = this.score;
                }
                shareModal.style.display = 'flex';
            });
            
            closeShare.addEventListener('click', () => {
                shareModal.style.display = 'none';
            });
            
            if (copyLink) {
                copyLink.addEventListener('click', () => {
                    // 复制游戏链接
                    const gameLink = window.location.href;
                    navigator.clipboard.writeText(gameLink).then(() => {
                        alert('链接已复制到剪贴板！');
                    }).catch(err => {
                        console.error('复制失败:', err);
                        alert('复制失败，请手动复制链接');
                    });
                });
            }
            
            if (copyImage) {
                copyImage.addEventListener('click', () => {
                    // 保存游戏画面作为分享图片
                    try {
                        const canvas = document.getElementById('gameCanvas');
                        const dataURL = canvas.toDataURL('image/png');
                        
                        // 创建下载链接
                        const link = document.createElement('a');
                        link.href = dataURL;
                        link.download = `跳一跳成绩_${this.score}.png`;
                        link.click();
                    } catch (err) {
                        console.error('保存图片失败:', err);
                        alert('保存图片失败');
                    }
                });
            }
        }
        
        // 游戏控制图标点击事件（已移除控制图标）
        // const controlItems = document.querySelectorAll('.control-item');
        // controlItems.forEach((item, index) => {
        //     item.addEventListener('click', () => {
        //         const instructions = [
        //             '长按屏幕进行蓄力，蓄力时间越长，跳跃力度越大',
        //             '松开屏幕即可跳跃，跳跃方向会自动朝向目标平台',
        //             '落在平台中心位置会获得双倍分数，并有特殊动画效果'
        //         ];
        //         alert(instructions[index]);
        //     });
        // });
        
        // 游戏规则按钮
        const rulesBtn = document.getElementById('rulesBtn');
        const rulesModal = document.getElementById('rulesModal');
        const closeRules = document.getElementById('closeRules');
        
        if (rulesBtn && rulesModal && closeRules) {
            rulesBtn.addEventListener('click', () => {
                rulesModal.style.display = 'flex';
            });
            
            closeRules.addEventListener('click', () => {
                rulesModal.style.display = 'none';
            });
            
            // 点击模态框外部关闭
            rulesModal.addEventListener('click', (e) => {
                if (e.target === rulesModal) {
                    rulesModal.style.display = 'none';
                }
            });
        }
    }
    

    
    initGame() {
        this.platforms = [];
        this.currentPlatform = 0;
        this.camera = { x: 0, y: 0 };
        this.particles = [];
        this.confettiParticles = [];
        this.props = [];
        this.power = 0;
        this.charging = false;
        this.effects = {
            perfect: false,
            perfectTimer: 0
        };
        
        // 创建第一个平台
        const firstPlatformX = 100;
        const firstPlatformY = this.canvas.height - 150;
        
        this.platforms.push(new Platform(
            firstPlatformX,
            firstPlatformY,
            100,
            60,
            this.platformColors[0]
        ));
        
        // 创建更多平台
        for (let i = 0; i < 6; i++) {
            this.addPlatform();
        }
        
        // 创建玩家
        this.player = new Player(
            firstPlatformX + 50,
            firstPlatformY - 15,
            this.currentSkin
        );
    }
    
    startGame() {
        this.state = 'playing';
        this.score = 0;
        this.totalJumps = 0; // 重置跳跃次数
        this.perfectLands = 0; // 重置完美着陆次数
        
        document.getElementById('score').textContent = '0';
        
        // 安全地更新统计元素（如果存在）
        const totalJumpsElement = document.getElementById('totalJumps');
        const perfectLandsElement = document.getElementById('perfectLands');
        if (totalJumpsElement) totalJumpsElement.textContent = '0';
        if (perfectLandsElement) perfectLandsElement.textContent = '0';
        document.getElementById('startScreen').classList.add('hidden');
        document.getElementById('gameOverScreen').classList.add('hidden');
        document.getElementById('winScreen').classList.add('hidden');
        
        // 隐藏设置弹窗
        const settingsModal = document.getElementById('settingsModal');
        if (settingsModal) {
            settingsModal.style.display = 'none';
        }
        
        document.getElementById('hint').style.display = 'block';
        
        this.initGame();
        
        // 播放背景音乐
        this.playBackgroundMusic();
    }
    
    addPlatform() {
        if (this.platforms.length === 0) return;
        
        const lastPlatform = this.platforms[this.platforms.length - 1];
        const colorIndex = this.platforms.length % this.platformColors.length;
        
        // 随机方向（左或右）
        const direction = Math.random() > 0.5 ? 1 : -1;
        
        // 随机距离（150-250像素），增加横向范围
        const distance = 150 + Math.random() * 100;
        
        // 随机高度变化
        const heightChange = -40 - Math.random() * 60;
        
        // 随机大小（70-110像素）
        const width = 70 + Math.random() * 40;
        const height = 40 + Math.random() * 30;
        
        const newX = lastPlatform.x + direction * distance;
        const newY = lastPlatform.y + heightChange;
        
        this.platforms.push(new Platform(
            newX,
            newY,
            width,
            height,
            this.platformColors[colorIndex]
        ));
        
        // 随机生成道具
        this.generateProp(newX, newY, width, height);
    }
    
    // 生成道具
    generateProp(platformX, platformY, platformWidth, platformHeight) {
        // 15%的概率生成道具（减少总体出现概率）
        if (Math.random() > 0.85) {
            // 精确放置在台阶中心点正上方，留出足够空间避免碰撞
            const propX = platformX + platformWidth / 2; // 台阶中心点
            const propY = platformY - 15; // 抬高位置，确保浮动时不会与台阶碰撞
            
            // 根据概率生成不同类型的道具
            const rand = Math.random();
            let propType;
            
            if (rand < 0.6) {
                // 60%的概率生成金币
                propType = 'coin';
            } else if (rand < 0.8) {
                // 20%的概率生成钻石
                propType = 'diamond';
            } else if (rand < 0.9) {
                // 10%的概率生成皇冠
                propType = 'crown';
            } else {
                // 10%的概率生成炸弹
                propType = 'bomb';
            }
            
            this.props.push(new Prop(propX, propY, propType));
        }
    }
    
    // 检查道具碰撞
    checkPropCollision() {
        for (let i = 0; i < this.props.length; i++) {
            const prop = this.props[i];
            if (prop.collected) continue;
            
            // 计算玩家与道具的距离
            const dx = this.player.x - prop.x;
            const dy = this.player.y - prop.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // 如果碰撞
            if (distance < 20) {
                // 收集道具
                prop.collect();
                
                // 处理炸弹道具
                if (prop.type === 'bomb') {
                    // 更新分数（扣分）
                    this.score += prop.score;
                    if (this.score < 0) this.score = 0; // 分数不能为负
                    document.getElementById('score').textContent = this.score;
                    
                    // 播放爆炸音效
                    this.playBombSound();
                    
                    // 生成爆炸特效
                    this.createExplosionParticles(prop.x, prop.y);
                    
                    // 屏幕震动效果
                    this.triggerScreenShake();
                } else {
                    // 处理普通道具
                    // 更新分数
                    this.score += prop.score;
                    document.getElementById('score').textContent = this.score;
                    
                    // 播放收集音效
                    this.playCollectSound(prop.type);
                    
                    // 生成收集特效
                    this.createCollectParticles(prop.x, prop.y, prop.color);
                }
                
                // 从数组中移除道具
                this.props.splice(i, 1);
                i--;
            }
        }
    }
    
    // 创建爆炸粒子特效
    createExplosionParticles(x, y) {
        // 爆炸中心闪光效果
        for (let i = 0; i < 5; i++) {
            this.particles.push(new Particle(x, y, '#ffffff', 100));
        }
        
        // 红色火焰效果
        for (let i = 0; i < 20; i++) {
            this.particles.push(new Particle(x, y, '#ff4500', 90));
        }
        
        // 橙色火焰效果
        for (let i = 0; i < 15; i++) {
            this.particles.push(new Particle(x, y, '#ff8c00', 80));
        }
        
        // 黄色火花效果
        for (let i = 0; i < 10; i++) {
            this.particles.push(new Particle(x, y, '#ffff00', 70));
        }
    }
    
    // 触发屏幕震动效果
    triggerScreenShake() {
        this.screenShake = 10;
    }
    
    startCharge(e) {
        if (this.state !== 'playing' || !this.player || this.player.jumping) return;
        
        this.state = 'charging';
        this.charging = true;
        this.power = 0;
        this.chargeDirection = 1;
        
        const powerBarContainer = document.getElementById('powerBarContainer');
        if (powerBarContainer) {
            powerBarContainer.classList.add('visible');
        }
        document.getElementById('hint').style.display = 'none';
    }
    
    jump(e) {
        if (this.state !== 'charging' || !this.player) return;
        
        this.state = 'jumping';
        this.charging = false;
        
        const powerBarContainer = document.getElementById('powerBarContainer');
        if (powerBarContainer) {
            powerBarContainer.classList.remove('visible');
        }
        
        // 播放起跳音效
        this.playJumpSound();
        
        // 计算跳跃力度
        const powerRatio = this.power / this.maxPower;
        const jumpStrength = 4 + powerRatio * 8;
        
        // 确定跳跃方向（朝向下一个平台）
        const nextPlatform = this.platforms[this.currentPlatform + 1];
        if (!nextPlatform) return;
        
        const dx = nextPlatform.x + nextPlatform.width / 2 - this.player.x;
        const dy = nextPlatform.y - this.player.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance === 0) return;
        
        // 设置玩家速度
        const vx = (dx / distance) * jumpStrength;
        const vy = -10 - powerRatio * 6;
        
        // 记录当前压缩状态，用于跳跃动画
        const currentSquash = 1 - (this.power / this.maxPower) * 0.6;
        const currentStretch = 1 + (this.power / this.maxPower) * 0.4;
        
        // 保存压缩状态，用于跳跃动画
        this.player.jump(vx, vy);
        
        // 跳跃粒子效果
        this.createJumpParticles();
    }
    
    createJumpParticles() {
        if (!this.player) return;
        
        for (let i = 0; i < 15; i++) {
            this.particles.push(new Particle(
                this.player.x,
                this.player.y + 15,
                '#ffe66d'
            ));
        }
    }
    
    createLandParticles(x, y, color, intensity) {
        const count = 20 + Math.floor(intensity * 0.5);
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, color, intensity));
        }
    }
    
    createConfetti(x, y) {
        for (let i = 0; i < 50; i++) {
            this.confettiParticles.push(new ConfettiParticle(x, y));
        }
    }
    
    update() {
        if (this.state === 'start' || this.state === 'gameover') return;
        
        // 蓄力
        if (this.charging) {
            this.power += this.chargeDirection * this.chargeSpeed;
            if (this.power >= this.maxPower) {
                this.power = this.maxPower;
                this.chargeDirection = -1;
            } else if (this.power <= 0) {
                this.power = 0;
                this.chargeDirection = 1;
            }
            
            const powerBar = document.getElementById('powerBar');
            if (powerBar) {
                powerBar.style.width = this.power + '%';
                // 动态颜色变化
                if (this.power < 33) {
                    powerBar.style.backgroundColor = '#4CAF50';
                } else if (this.power < 66) {
                    powerBar.style.backgroundColor = '#FFC107';
                } else {
                    powerBar.style.backgroundColor = '#F44336';
                }
            }
            
            // 玩家压缩动画
            if (this.player) {
                const squash = 1 - (this.power / this.maxPower) * 0.6; // 增加压缩幅度
                this.player.scaleY = squash;
                this.player.scaleX = 1 + (this.power / this.maxPower) * 0.4; // 增加横向拉伸
            }
            
            // 播放蓄力音效（每10%播放一次）
            if (Math.floor(this.power) % 10 === 0) {
                this.playChargeSound(this.power);
            }
        }
        
        // 更新玩家
        if (this.player) {
            this.player.update();
        }
        
        // 更新粒子
        this.particles = this.particles.filter(p => {
            p.update();
            return p.life > 0;
        });
        
        // 更新彩带动画
        this.confettiParticles = this.confettiParticles.filter(p => {
            p.update();
            return p.life > 0;
        });
        
        // 更新道具
        this.props = this.props.filter(prop => {
            prop.update();
            return !prop.collected;
        });
        
        // 检查道具碰撞
        if (this.player && !this.player.jumping) {
            this.checkPropCollision();
        }
        
        // 检查着陆
        if (this.player && this.player.jumping && this.player.vy > 0) {
            this.checkLanding();
        }
        
        // 检查掉落
        if (this.player && this.player.y > this.camera.y + this.canvas.height + 200) {
            this.gameOver();
        }
        
        // 更新相机
        this.updateCamera();
        
        // 更新特效
        if (this.effects.perfect) {
            this.effects.perfectTimer--;
            if (this.effects.perfectTimer <= 0) {
                this.effects.perfect = false;
            }
        }
    }
    
    checkLanding() {
        for (let i = 0; i < this.platforms.length; i++) {
            const platform = this.platforms[i];
            
            if (this.player.x > platform.x &&
                this.player.x < platform.x + platform.width &&
                this.player.y + 15 > platform.y &&
                this.player.y + 15 < platform.y + platform.height + 20) {
                
                // 计算撞击力度
                const impact = Math.abs(this.player.vy) * 10;
                
                // 着陆成功！
                this.player.land(platform.y, impact);
                this.state = 'playing';
                
                // 播放落地音效
                this.playLandSound(impact);
                
                // 着陆粒子（带撞击强度）
                this.createLandParticles(this.player.x, platform.y, platform.color, impact);
                
                // 平台震动效果
                platform.shake = impact;
                
                // 始终更新currentPlatform为当前平台索引
                this.currentPlatform = i;
                
                // 计算得分
                if (i > this.currentPlatform - 1) {
                    this.totalJumps++;
                    
                    // 检查是否落在中心
                    const centerX = platform.x + platform.width / 2;
                    const distFromCenter = Math.abs(this.player.x - centerX);
                    const centerRadius = platform.width * 0.2;
                    
                    if (distFromCenter < centerRadius) {
                        // 完美着陆！
                        this.score += 2;
                        this.perfectLands++;
                        this.createPerfectEffect(centerX, platform.y, impact);
                        this.createConfetti(centerX, platform.y);
                        this.playPerfectSound();
                        this.effects.perfect = true;
                        this.effects.perfectTimer = 60;
                    } else {
                        this.score += 1;
                    }
                    
                    document.getElementById('score').textContent = this.score;
                    
                    // 添加新平台
                    this.addPlatform();
                    
                    // 不再保存统计数据到localStorage，每局游戏独立统计
                    
                    // 更新统计信息显示
                    const totalJumpsElement = document.getElementById('totalJumps');
                    const perfectLandsElement = document.getElementById('perfectLands');
                    if (totalJumpsElement) {
                        totalJumpsElement.textContent = this.totalJumps;
                    }
                    if (perfectLandsElement) {
                        perfectLandsElement.textContent = this.perfectLands;
                    }
                }
                
                break;
            }
        }
    }
    
    createPerfectEffect(x, y, intensity) {
        const count = 25 + Math.floor(intensity * 0.3);
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, '#ffd700', intensity));
        }
    }
    
    updateCamera() {
        if (!this.player) return;
        
        const targetX = this.player.x - this.canvas.width / 3;
        const targetY = this.player.y - this.canvas.height / 2;
        
        this.camera.x += (targetX - this.camera.x) * 0.08;
        this.camera.y += (targetY - this.camera.y) * 0.08;
    }
    
    gameOver() {
        this.state = 'gameover';
        document.getElementById('gameOverScreen').classList.remove('hidden');
        document.getElementById('finalScore').textContent = this.score;
        
        // 停止背景音乐
        this.stopBackgroundMusic();
        
        // 检查新纪录
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
            localStorage.setItem('jumpJumpBest', this.bestScore.toString());
            document.getElementById('bestScore').textContent = this.bestScore;
            document.getElementById('newRecord').classList.add('visible');
        } else {
            document.getElementById('newRecord').classList.remove('visible');
        }
        
        // 更新统计信息
        const totalJumpsElement = document.getElementById('totalJumps');
        const perfectLandsElement = document.getElementById('perfectLands');
        const finalTotalJumpsElement = document.getElementById('finalTotalJumps');
        const finalPerfectLandsElement = document.getElementById('finalPerfectLands');
        if (totalJumpsElement) {
            totalJumpsElement.textContent = this.totalJumps;
        }
        if (perfectLandsElement) {
            perfectLandsElement.textContent = this.perfectLands;
        }
        if (finalTotalJumpsElement) {
            finalTotalJumpsElement.textContent = this.totalJumps;
        }
        if (finalPerfectLandsElement) {
            finalPerfectLandsElement.textContent = this.perfectLands;
        }
    }
    
    draw() {
        // 清空画布
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        gradient.addColorStop(0, '#87CEEB');
        gradient.addColorStop(1, '#98D8C8');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.save();
        this.ctx.translate(-this.camera.x, -this.camera.y);
        
        // 绘制平台
        this.platforms.forEach(platform => platform.draw(this.ctx));
        
        // 绘制粒子
        this.particles.forEach(p => p.draw(this.ctx));
        
        // 绘制彩带动画
        this.confettiParticles.forEach(p => p.draw(this.ctx));
        
        // 绘制道具
        this.props.forEach(prop => prop.draw(this.ctx));
        
        // 绘制玩家
        if (this.player) {
            this.player.draw(this.ctx);
        }
        
        // 绘制完美着陆特效 - 美式力量感风格
        if (this.effects.perfect) {
            const alpha = this.effects.perfectTimer / 60;
            this.ctx.globalAlpha = alpha;
            
            // 绘制背景光晕
            this.ctx.shadowColor = '#ff6b35';
            this.ctx.shadowBlur = 20;
            this.ctx.fillStyle = 'rgba(255, 107, 53, 0.3)';
            this.ctx.beginPath();
            this.ctx.arc(this.player.x, this.player.y - 60, 40, 0, Math.PI * 2);
            this.ctx.fill();
            
            // 绘制力量感文字
            this.ctx.font = 'bold 28px Impact, Arial Black, sans-serif';
            this.ctx.fillStyle = '#ff6b35';
            this.ctx.textAlign = 'center';
            this.ctx.shadowColor = '#000';
            this.ctx.shadowBlur = 5;
            this.ctx.fillText('PERFECT!!!', this.player.x, this.player.y - 50);
            
            // 绘制闪电图标
            this.ctx.font = '32px Arial';
            this.ctx.fillText('⚡', this.player.x + 80, this.player.y - 50);
            
            this.ctx.globalAlpha = 1;
            this.ctx.shadowBlur = 0;
        }
        
        this.ctx.restore();
    }
    
    loop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.loop());
    }
}

// 玩家类
class Player {
    constructor(x, y, skin) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.width = 30;
        this.height = 30;
        this.jumping = false;
        this.scaleX = 1;
        this.scaleY = 1;
        this.rotation = 0;
        this.landSquash = 0;
        this.skin = skin;
        this.eyes = skin.eyes;
    }
    
    jump(vx, vy) {
        this.vx = vx;
        this.vy = vy;
        this.jumping = true;
        this.landSquash = 0;
        // 保持当前的压缩状态，在跳跃过程中逐渐恢复
        this.jumpSquash = this.scaleY;
        this.jumpStretch = this.scaleX;
    }
    
    land(platformY, impact) {
        this.y = platformY - 15;
        this.vy = 0;
        this.vx = 0;
        this.jumping = false;
        this.rotation = 0;
        
        // 根据撞击力度产生挤压效果
        this.landSquash = Math.min(0.5, impact / 100);
        this.scaleY = 1 - this.landSquash;
        this.scaleX = 1 + this.landSquash * 0.5;
    }
    
    update() {
        if (this.jumping) {
            this.vy += 0.5; // 重力
            this.x += this.vx;
            this.y += this.vy;
            this.rotation += 0.05;
            
            // 跳跃过程中逐渐恢复形状
            if (this.jumpSquash && this.jumpStretch) {
                this.jumpSquash = Math.min(1, this.jumpSquash + 0.05);
                this.jumpStretch = Math.max(1, this.jumpStretch - 0.03);
                this.scaleY = this.jumpSquash;
                this.scaleX = this.jumpStretch;
            }
        } else {
            // 恢复形状
            if (this.landSquash > 0) {
                this.landSquash *= 0.9;
                this.scaleY = 1 - this.landSquash;
                this.scaleX = 1 + this.landSquash * 0.5;
            }
        }
    }
    
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.scale(this.scaleX, this.scaleY);
        
        // 底部阴影 - 增强立体感
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 8, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // 身体 - 使用更复杂的渐变增加立体感
        const gradient = ctx.createRadialGradient(-8, -8, 0, 5, 5, 20);
        gradient.addColorStop(0, shadeColor(this.skin.color, 40));
        gradient.addColorStop(0.6, this.skin.color);
        gradient.addColorStop(1, shadeColor(this.skin.color, -20));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        
        // 边缘高光 - 增强光泽感
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        
        // 主要高光 - 更明显的设计
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.arc(-8, -8, 7, 0, Math.PI * 2);
        ctx.fill();
        
        // 次要高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.arc(6, -4, 5, 0, Math.PI * 2);
        ctx.fill();
        
        // 眼睛 - 更精致的设计
        ctx.fillStyle = this.eyes;
        ctx.beginPath();
        ctx.arc(-6, -4, 6, 0, Math.PI * 2);
        ctx.arc(6, -4, 6, 0, Math.PI * 2);
        ctx.fill();
        
        // 眼珠 - 更生动的效果
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(-5, -3, 3, 0, Math.PI * 2);
        ctx.arc(7, -3, 3, 0, Math.PI * 2);
        ctx.fill();
        
        // 眼球高光
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-6, -4, 2, 0, Math.PI * 2);
        ctx.arc(5, -5, 2, 0, Math.PI * 2);
        ctx.fill();
        
        // 嘴巴 - 更可爱的设计
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 5, 7, 0, Math.PI);
        ctx.stroke();
        
        // 腮红 - 增加可爱感
        ctx.fillStyle = 'rgba(255, 105, 180, 0.3)';
        ctx.beginPath();
        ctx.arc(-10, 2, 3, 0, Math.PI * 2);
        ctx.arc(10, 2, 3, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.restore();
    }
}

// 平台类
class Platform {
    constructor(x, y, width, height, color) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.color = color;
        this.shake = 0;
        this.originalX = x;
        this.originalY = y;
    }
    
    draw(ctx) {
        // 震动效果
        let shakeX = 0;
        let shakeY = 0;
        if (this.shake > 0) {
            shakeX = (Math.random() - 0.5) * this.shake;
            shakeY = (Math.random() - 0.5) * this.shake;
            this.shake *= 0.9;
            if (this.shake < 0.5) this.shake = 0;
        }
        
        const drawX = this.x + shakeX;
        const drawY = this.y + shakeY;
        
        // 底部阴影 - 增强立体感
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath();
        ctx.roundRect(drawX + 10, drawY + 10, this.width, this.height, 8);
        ctx.fill();
        
        // 主体 - 使用更复杂的渐变增加立体感
        const gradient = ctx.createLinearGradient(drawX, drawY, drawX, drawY + this.height);
        gradient.addColorStop(0, shadeColor(this.color, 20));
        gradient.addColorStop(0.5, this.color);
        gradient.addColorStop(1, shadeColor(this.color, -30));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(drawX, drawY, this.width, this.height, 10);
        ctx.fill();
        
        // 顶部高光 - 更明显的渐变
        const topGradient = ctx.createLinearGradient(drawX, drawY, drawX, drawY + 20);
        topGradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
        topGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
        topGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = topGradient;
        ctx.beginPath();
        ctx.roundRect(drawX, drawY, this.width, 20, 10);
        ctx.fill();
        
        // 侧边高光
        const sideGradient = ctx.createLinearGradient(drawX, drawY, drawX + 12, drawY);
        sideGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
        sideGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sideGradient;
        ctx.beginPath();
        ctx.roundRect(drawX, drawY, 12, this.height, 10);
        ctx.fill();
        
        // 边框 - 更精致的效果
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(drawX, drawY, this.width, this.height, 10);
        ctx.stroke();
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(drawX, drawY, this.width, this.height, 10);
        ctx.stroke();
        
        // 中心点标记 - 更精致的设计
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(drawX + this.width / 2, drawY + this.height / 2, 10, 0, Math.PI * 2);
        ctx.fill();
        
        // 中心高光
        ctx.fillStyle = 'rgba(255, 255, 255, 1)';
        ctx.beginPath();
        ctx.arc(drawX + this.width / 2 - 4, drawY + this.height / 2 - 4, 4, 0, Math.PI * 2);
        ctx.fill();
        
        // 中心装饰 - 增加高级感
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(drawX + this.width / 2, drawY + this.height / 2, 6, 0, Math.PI * 2);
        ctx.stroke();
    }
}

// 粒子类
class Particle {
    constructor(x, y, color, intensity = 50) {
        this.x = x;
        this.y = y;
        const speedMultiplier = 1 + intensity / 100;
        this.vx = (Math.random() - 0.5) * 8 * speedMultiplier;
        this.vy = (Math.random() - 0.5) * 8 * speedMultiplier - 3;
        this.color = color;
        this.life = 40 + Math.floor(intensity / 5);
        this.size = (Math.random() * 6 + 3) * (1 + intensity / 200);
        this.gravity = 0.2;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.life--;
        this.size *= 0.95;
    }
    
    draw(ctx) {
        ctx.globalAlpha = this.life / 40;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

// 辅助函数：调整颜色亮度
function shadeColor(color, percent) {
    let R = parseInt(color.substring(1, 3), 16);
    let G = parseInt(color.substring(3, 5), 16);
    let B = parseInt(color.substring(5, 7), 16);

    R = parseInt(R * (100 + percent) / 100);
    G = parseInt(G * (100 + percent) / 100);
    B = parseInt(B * (100 + percent) / 100);

    R = (R < 255) ? R : 255;
    G = (G < 255) ? G : 255;
    B = (B < 255) ? B : 255;

    R = Math.round(R);
    G = Math.round(G);
    B = Math.round(B);

    const RR = ((R.toString(16).length === 1) ? "0" + R.toString(16) : R.toString(16));
    const GG = ((G.toString(16).length === 1) ? "0" + G.toString(16) : G.toString(16));
    const BB = ((B.toString(16).length === 1) ? "0" + B.toString(16) : B.toString(16));

    return "#" + RR + GG + BB;
}

// 道具类
class Prop {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.rotation = 0;
        this.floatOffset = 0;
        this.collected = false;
        
        // 所有道具使用中等尺寸和中等的动画属性
        this.size = 20; // 中等尺寸
        this.rotationSpeed = (Math.random() - 0.5) * 0.1;
        this.floatSpeed = 0.05;
        this.floatAmplitude = 3; // 减小浮动幅度，避免与台阶碰撞
        
        // 根据类型设置分数和颜色
        switch (type) {
            case 'coin':
                this.score = 1;
                this.color = '#ffd700';
                break;
            case 'diamond':
                this.score = 3;
                this.color = '#00bcd4';
                break;
            case 'crown':
                this.score = 10;
                this.color = '#ff5722';
                break;
            case 'bomb':
                this.score = -10; // 扣分
                this.color = '#333333';
                break;
        }
    }
    
    update() {
        if (this.collected) return;
        
        // 平滑的正弦曲线浮动动画
        this.floatOffset += this.floatSpeed;
        // 保存初始Y位置，确保道具围绕初始位置浮动
        if (!this.initialY) {
            this.initialY = this.y;
        }
        this.y = this.initialY - this.floatAmplitude * Math.sin(this.floatOffset);
        
        // 旋转动画
        this.rotation += this.rotationSpeed;
    }
    
    draw(ctx) {
        if (this.collected) return;
        
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        
        // 绘制道具
        switch (this.type) {
            case 'coin':
                // 金币 - 更像钱币的样子
                ctx.fillStyle = this.color;
                ctx.beginPath();
                ctx.arc(0, 0, this.size / 2, 0, Math.PI * 2);
                ctx.fill();
                
                // 金币纹理 - 钱币样式
                ctx.fillStyle = '#ffed4e';
                ctx.beginPath();
                ctx.arc(0, 0, this.size / 3, 0, Math.PI * 2);
                ctx.fill();
                
                // 金币边缘
                ctx.strokeStyle = '#e6c200';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, this.size / 2, 0, Math.PI * 2);
                ctx.stroke();
                
                // 钱币中心图案
                ctx.fillStyle = '#e6c200';
                ctx.beginPath();
                ctx.arc(0, 0, this.size / 6, 0, Math.PI * 2);
                ctx.fill();
                break;
                
            case 'diamond':
                // 钻石 - 使用表情符号
                ctx.font = `${this.size}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('💎', 0, 0);
                break;
                
            case 'crown':
                // 皇冠 - 使用表情符号
                ctx.font = `${this.size}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('👑', 0, 0);
                break;
                
            case 'bomb':
                // 炸弹 - 使用表情符号
                ctx.font = `${this.size}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('💣', 0, 0);
                break;
        }
        
        ctx.restore();
    }
    
    collect() {
        this.collected = true;
    }
}

// 彩带动画粒子类
class ConfettiParticle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 10;
        this.vy = (Math.random() - 0.5) * 10 - 5;
        this.color = this.getRandomColor();
        this.life = 60;
        this.size = Math.random() * 8 + 4;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;
        this.gravity = 0.3;
    }
    
    getRandomColor() {
        const colors = ['#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181', '#aa96da', '#fcbad3', '#a8d8ea', '#dcedc1', '#ffd3b6'];
        return colors[Math.floor(Math.random() * colors.length)];
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += this.gravity;
        this.rotation += this.rotationSpeed;
        this.life--;
        this.size *= 0.98;
    }
    
    draw(ctx) {
        ctx.globalAlpha = this.life / 60;
        ctx.fillStyle = this.color;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
        ctx.restore();
        ctx.globalAlpha = 1;
    }
}

// 启动游戏
let game;
window.onload = () => {
    // 隐藏加载屏幕
    const loadingScreen = document.getElementById('loadingScreen');
    if (loadingScreen) {
        loadingScreen.classList.add('hidden');
    }
    
    try {
        game = new JumpJump();
        console.log('游戏初始化成功');
    } catch (error) {
        console.error('游戏初始化失败:', error);
        // 显示错误信息
        const startScreen = document.getElementById('startScreen');
        if (startScreen) {
            startScreen.classList.remove('hidden');
        }
    }
};
