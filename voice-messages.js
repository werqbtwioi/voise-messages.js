// voice-messages.js - ПОЛНЫЙ МОДУЛЬ ГОЛОСОВЫХ СООБЩЕНИЙ (ТЕЛЕГРАМ СТИЛЬ) - УЛУЧШЕННАЯ ВЕРСИЯ
console.log('🎤 Загрузка модуля голосовых сообщений...');

let voiceRecorder = null;
let voiceChunks = [];
let isRecording = false;
let recordingStartTime = null;
let recordingTimer = null;
let recordingNotification = null;
let currentVoiceMessageAudio = null;
let recordingTimeout = null;
let isRecordingCancelled = false;
let isButtonPressed = false;
let buttonPressTimer = null;
let voiceMessageQueue = [];
let isProcessingQueue = false;

// НАЧАТЬ ЗАПИСЬ ГОЛОСОВОГО СООБЩЕНИЯ (как в Telegram) - УЛУЧШЕННАЯ
function startVoiceRecording() {
    console.log('🎤 Начало записи голосового сообщения');
    
    // Защита от повторного нажатия
    if (isButtonPressed) {
        console.log('⏳ Кнопка уже нажата, игнорируем');
        return;
    }
    
    isButtonPressed = true;
    
    // Обновляем UI кнопки с анимацией
    const voiceBtn = document.querySelector('.voice-record-btn');
    if (voiceBtn) {
        voiceBtn.classList.add('button-pressed');
        voiceBtn.classList.add('voice-recording');
        voiceBtn.innerHTML = '⏺️';
        voiceBtn.title = 'Отпустите чтобы отправить';
        
        // Добавляем анимацию нажатия
        setTimeout(() => {
            voiceBtn.style.transform = 'scale(1.1)';
            voiceBtn.style.boxShadow = '0 0 0 8px rgba(102, 126, 234, 0.3)';
        }, 50);
    }
    
    // Сброс флагов
    isRecordingCancelled = false;
    
    // Находим кнопки
    const sendBtn = document.getElementById('sendBtn');
    const messageInput = document.getElementById('messageInput');
    
    if (sendBtn) sendBtn.disabled = true;
    if (messageInput) messageInput.disabled = true;
    
    // Показываем уведомление о записи с анимацией
    showRecordingNotification();
    
    // Небольшая задержка перед началом записи (как в Telegram)
    buttonPressTimer = setTimeout(() => {
        actuallyStartRecording();
    }, 100);
}

// Фактический запуск записи
function actuallyStartRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showNotification('Ваш браузер не поддерживает запись аудио', 'error');
        resetVoiceUI();
        return;
    }
    
    navigator.mediaDevices.getUserMedia({ 
        audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 44100,
            channelCount: 1
        }
    })
    .then(stream => {
        console.log('🎤 Микрофон доступен, начинаю запись');
        
        try {
            voiceRecorder = new MediaRecorder(stream, {
                mimeType: 'audio/webm;codecs=opus',
                audioBitsPerSecond: 128000
            });
            
            voiceChunks = [];
            recordingStartTime = Date.now();
            
            voiceRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    voiceChunks.push(event.data);
                }
            };
            
            voiceRecorder.onstop = () => {
                console.log('⏹️ Запись остановлена');
                
                if (isRecordingCancelled) {
                    console.log('🚫 Запись отменена пользователем');
                    removeRecordingNotification();
                    stream.getTracks().forEach(track => track.stop());
                    resetVoiceUI();
                    return;
                }
                
                // Проверяем минимальную длительность (0.5 секунды)
                const duration = (Date.now() - recordingStartTime) / 1000;
                if (duration < 0.5) {
                    showNotification('Слишком короткое сообщение', 'warning');
                    removeRecordingNotification();
                    stream.getTracks().forEach(track => track.stop());
                    resetVoiceUI();
                    return;
                }
                
                const audioBlob = new Blob(voiceChunks, { type: 'audio/webm' });
                const audioUrl = URL.createObjectURL(audioBlob);
                
                // Создаем голосовое сообщение
                createVoiceMessage(audioBlob, audioUrl, duration);
                
                // Останавливаем поток
                stream.getTracks().forEach(track => track.stop());
                
                // Восстанавливаем UI
                resetVoiceUI();
                
                // Убираем уведомление
                removeRecordingNotification();
                
                isRecording = false;
                isButtonPressed = false;
            };
            
            voiceRecorder.onerror = (event) => {
                console.error('❌ Ошибка записи:', event.error);
                showNotification('Ошибка записи аудио', 'error');
                
                resetVoiceUI();
                removeRecordingNotification();
                stream.getTracks().forEach(track => track.stop());
                isRecording = false;
                isButtonPressed = false;
            };
            
            // Начинаем запись
            voiceRecorder.start(100);
            isRecording = true;
            
            // Обновляем уведомление с таймером
            updateRecordingNotification();
            
            // Автоматическая остановка через 60 секунд
            recordingTimer = setTimeout(() => {
                if (isRecording && voiceRecorder && voiceRecorder.state === 'recording') {
                    console.log('⏱️ Автоматическая остановка записи (таймаут)');
                    stopVoiceRecording();
                }
            }, 60000);
            
        } catch (error) {
            console.error('❌ Ошибка создания MediaRecorder:', error);
            showNotification('Ошибка инициализации записи', 'error');
            stream.getTracks().forEach(track => track.stop());
            
            resetVoiceUI();
            removeRecordingNotification();
            isButtonPressed = false;
        }
    })
    .catch(err => {
        console.error('❌ Ошибка доступа к микрофону:', err);
        showNotification('Не удалось получить доступ к микрофону', 'error');
        
        resetVoiceUI();
        removeRecordingNotification();
        isButtonPressed = false;
    });
}

// ОСТАНОВИТЬ ЗАПИСЬ ГОЛОСОВОГО СООБЩЕНИЯ
function stopVoiceRecording() {
    console.log('🛑 Остановка записи голосового сообщения');
    
    // Очищаем таймер задержки если еще не начали запись
    if (buttonPressTimer) {
        clearTimeout(buttonPressTimer);
        buttonPressTimer = null;
    }
    
    if (voiceRecorder && voiceRecorder.state === 'recording') {
        voiceRecorder.stop();
        isRecording = false;
        
        if (recordingTimer) {
            clearTimeout(recordingTimer);
            recordingTimer = null;
        }
    } else if (isButtonPressed) {
        // Если кнопка была нажата, но запись еще не началась
        console.log('⚠️ Запись не успела начаться');
        resetVoiceUI();
        removeRecordingNotification();
        isButtonPressed = false;
    }
}

// ОТМЕНИТЬ ЗАПИСЬ ГОЛОСОВОГО (свайп в сторону)
function cancelVoiceRecording() {
    console.log('🚫 Отмена записи голосового сообщения');
    isRecordingCancelled = true;
    stopVoiceRecording();
}

// ОБНОВИТЬ УВЕДОМЛЕНИЕ О ЗАПИСИ С ТАЙМЕРОМ
function updateRecordingNotification() {
    if (!recordingNotification || !recordingStartTime) return;
    
    const duration = Math.floor((Date.now() - recordingStartTime) / 1000);
    const timerElement = recordingNotification.querySelector('.recording-timer');
    
    if (timerElement) {
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        timerElement.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
    
    // Обновляем каждую секунду
    if (isRecording) {
        setTimeout(updateRecordingNotification, 1000);
    }
}

// СБРОСИТЬ UI ПОСЛЕ ЗАПИСИ
function resetVoiceUI() {
    const voiceBtn = document.querySelector('.voice-record-btn');
    const sendBtn = document.getElementById('sendBtn');
    const messageInput = document.getElementById('messageInput');
    
    if (voiceBtn) {
        // Анимация отпускания кнопки
        voiceBtn.classList.add('voice-releasing');
        voiceBtn.classList.remove('button-pressed', 'voice-recording');
        
        setTimeout(() => {
            voiceBtn.classList.remove('voice-releasing');
            voiceBtn.innerHTML = '🎤';
            voiceBtn.title = 'Записать голосовое сообщение (удерживайте)';
            voiceBtn.style.transform = '';
            voiceBtn.style.boxShadow = '';
        }, 300);
    }
    
    if (sendBtn) sendBtn.disabled = false;
    if (messageInput) messageInput.disabled = false;
    
    isButtonPressed = false;
}

// ПОКАЗАТЬ УВЕДОМЛЕНИЕ О ЗАПИСИ - УЛУЧШЕННАЯ ВЕРСИЯ
function showRecordingNotification() {
    // Убираем предыдущие уведомления
    if (recordingNotification) {
        recordingNotification.remove();
    }
    
    recordingNotification = document.createElement('div');
    recordingNotification.className = 'notification recording-notification';
    recordingNotification.id = 'recordingNotification';
    
    recordingNotification.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
            <div style="display: flex; align-items: center; gap: 10px;">
                <div style="position: relative;">
                    <span style="font-size: 20px; display: block; animation: pulse-microphone 1s infinite;">🎤</span>
                    <div style="position: absolute; top: -2px; right: -2px; width: 8px; height: 8px; background: #ff4757; border-radius: 50%;"></div>
                </div>
                <div>
                    <div style="font-weight: 600; font-size: 14px;">Идет запись...</div>
                    <div style="font-size: 12px; opacity: 0.9;">Отпустите чтобы отправить, смахните влево для отмены</div>
                </div>
                <div class="recording-dots" style="display: flex; gap: 4px; margin-left: 15px;">
                    <div class="recording-dot"></div>
                    <div class="recording-dot"></div>
                    <div class="recording-dot"></div>
                </div>
                <div style="margin-left: 10px; font-family: monospace; font-weight: 600; font-size: 14px;" class="recording-timer">
                    0:00
                </div>
            </div>
            <div style="display: flex; gap: 10px;">
                <button onclick="cancelVoiceRecording()" 
                        style="background: rgba(255,255,255,0.2); border: none; color: white; 
                               width: 36px; height: 36px; border-radius: 50%; font-size: 18px; 
                               cursor: pointer; display: flex; align-items: center; justify-content: center;
                               transition: all 0.3s;">
                    ❌
                </button>
            </div>
        </div>
        <div style="margin-top: 10px; width: 100%; height: 4px; background: rgba(255,255,255,0.2); border-radius: 2px; overflow: hidden;">
            <div class="recording-progress" style="width: 0%; height: 100%; background: white; transition: width 1s linear;"></div>
        </div>
    `;
    
    // Анимация микрофона
    const style = document.createElement('style');
    style.textContent = `
        @keyframes pulse-microphone {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.1); }
        }
    `;
    document.head.appendChild(style);
    
    // Обновляем прогресс-бар
    const progressBar = recordingNotification.querySelector('.recording-progress');
    const updateProgressBar = () => {
        if (progressBar && isRecording) {
            const progress = Math.min(((Date.now() - recordingStartTime) / 60000) * 100, 100);
            progressBar.style.width = `${progress}%`;
            setTimeout(updateProgressBar, 100);
        }
    };
    updateProgressBar();
    
    // Свайп для отмены (как в Telegram)
    let startX = 0;
    let startY = 0;
    let isSwiping = false;
    let cancelHint = null;
    
    recordingNotification.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        isSwiping = false;
        
        // Показываем подсказку о свайпе
        if (!cancelHint) {
            cancelHint = document.createElement('div');
            cancelHint.innerHTML = '← Смахните для отмены';
            cancelHint.style.cssText = `
                position: absolute;
                top: 50%;
                right: 20px;
                transform: translateY(-50%);
                background: rgba(255,255,255,0.9);
                color: #333;
                padding: 5px 10px;
                border-radius: 10px;
                font-size: 12px;
                opacity: 0;
                transition: opacity 0.3s;
                pointer-events: none;
            `;
            recordingNotification.appendChild(cancelHint);
            
            setTimeout(() => {
                cancelHint.style.opacity = '1';
            }, 100);
            
            setTimeout(() => {
                if (cancelHint) {
                    cancelHint.style.opacity = '0';
                    setTimeout(() => {
                        if (cancelHint && cancelHint.parentNode) {
                            cancelHint.parentNode.removeChild(cancelHint);
                            cancelHint = null;
                        }
                    }, 300);
                }
            }, 2000);
        }
    });
    
    recordingNotification.addEventListener('touchmove', (e) => {
        const currentX = e.touches[0].clientX;
        const currentY = e.touches[0].clientY;
        const diffX = currentX - startX;
        const diffY = currentY - startY;
        
        // Только горизонтальный свайп
        if (Math.abs(diffX) > 30 && Math.abs(diffY) < 50 && !isSwiping) {
            isSwiping = true;
            
            // Анимация свайпа
            recordingNotification.style.transform = `translateX(${diffX}px)`;
            recordingNotification.style.opacity = `${1 - Math.abs(diffX) / 100}`;
            
            if (diffX < -50) {
                // Свайп влево - отмена
                cancelVoiceRecording();
            }
        }
    });
    
    recordingNotification.addEventListener('touchend', () => {
        // Возвращаем на место если не свайпнули
        if (!isSwiping) {
            recordingNotification.style.transform = '';
            recordingNotification.style.opacity = '';
        }
    });
    
    document.body.appendChild(recordingNotification);
}

// УБРАТЬ УВЕДОМЛЕНИЕ О ЗАПИСИ
function removeRecordingNotification() {
    if (recordingNotification) {
        recordingNotification.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => {
            if (recordingNotification.parentNode) {
                recordingNotification.parentNode.removeChild(recordingNotification);
            }
            recordingNotification = null;
        }, 300);
    }
}

// СОЗДАТЬ ГОЛОСОВОЕ СООБЩЕНИЕ - ТЕЛЕГРАМ СТИЛЬ
function createVoiceMessage(audioBlob, audioUrl, duration) {
    console.log('🎵 Создание голосового сообщения, длительность:', duration.toFixed(1), 'сек');
    
    if (!window.currentUser || !window.currentContext) {
        showNotification('Не выбран чат', 'warning');
        return;
    }
    
    const messageId = `voice_${window.currentUser.id}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    
    const message = {
        id: messageId,
        text: '🎤 Голосовое сообщение',
        sender: window.currentUser.id,
        senderName: window.currentUser.username,
        avatar: window.currentUser.avatar || generateAvatar(window.currentUser.username),
        contextId: window.currentContext.id,
        timestamp: new Date().toISOString(),
        type: 'voice',
        audioUrl: audioUrl,
        duration: Math.round(duration),
        size: audioBlob.size,
        waveform: generateWaveform(duration) // Генерируем фейковую волновую форму
    };
    
    // Добавляем в очередь для обработки
    voiceMessageQueue.push({ message, audioBlob });
    
    // Обрабатываем очередь если еще не обрабатываем
    if (!isProcessingQueue) {
        processVoiceMessageQueue();
    }
}

// ОБРАБОТАТЬ ОЧЕРЕДЬ ГОЛОСОВЫХ СООБЩЕНИЙ
function processVoiceMessageQueue() {
    if (voiceMessageQueue.length === 0) {
        isProcessingQueue = false;
        return;
    }
    
    isProcessingQueue = true;
    const { message, audioBlob } = voiceMessageQueue.shift();
    
    // Показываем сообщение в чате
    displayVoiceMessageTelegramStyle(message, true);
    
    // Отправляем на сервер через WebSocket
    if (window.socket && window.socket.connected) {
        // Конвертируем Blob в base64 для отправки
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1];
            
            window.socket.emit('send_message', {
                ...message,
                audioData: base64Audio,
                audioSize: audioBlob.size
            });
            
            console.log('📡 Голосовое сообщение отправлено на сервер');
            
            // Продолжаем обработку очереди
            setTimeout(() => processVoiceMessageQueue(), 100);
        };
        reader.readAsDataURL(audioBlob);
    } else {
        // Сохраняем локально
        saveVoiceMessage(message);
        
        // Продолжаем обработку очереди
        setTimeout(() => processVoiceMessageQueue(), 100);
    }
    
    // Прокручиваем вниз
    scrollToBottom();
    
    // Воспроизводим звук отправки
    playSendSound();
}

// СОХРАНИТЬ ГОЛОСОВОЕ СООБЩЕНИЕ ЛОКАЛЬНО
function saveVoiceMessage(message) {
    const contextMessages = window.messages.get(message.contextId) || [];
    
    // Проверяем нет ли уже такого сообщения
    if (!contextMessages.some(msg => msg.id === message.id)) {
        contextMessages.push(message);
        window.messages.set(message.contextId, contextMessages);
        
        // Сохраняем в localStorage
        try {
            localStorage.setItem(`mxm_messages_${message.contextId}`, JSON.stringify(contextMessages));
            console.log('💾 Голосовое сообщение сохранено');
        } catch (e) {
            console.error('❌ Ошибка сохранения голосового сообщения:', e);
        }
    }
}

// СГЕНЕРИРОВАТЬ ФЕЙКОВУЮ ВОЛНОВУЮ ФОРМУ (как в Telegram)
function generateWaveform(duration) {
    const points = Math.min(50, Math.floor(duration * 5)); // 5 точек в секунду, максимум 50
    const waveform = [];
    
    for (let i = 0; i < points; i++) {
        // Генерируем случайные высоты волн
        const height = 20 + Math.random() * 60;
        waveform.push(Math.round(height));
    }
    
    return waveform;
}

// ОТОБРАЗИТЬ ГОЛОСОВОЕ СООБЩЕНИЕ В СТИЛЕ TELEGRAM
function displayVoiceMessageTelegramStyle(data, isOwn = false) {
    const container = document.getElementById('messagesContainer');
    if (!container) return;
    
    // Убираем приветственный экран если есть
    const welcomeScreen = container.querySelector('div[style*="text-align: center"]');
    if (welcomeScreen) {
        welcomeScreen.remove();
    }
    
    const time = new Date(data.timestamp).toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
    
    // Форматируем длительность
    const durationFormatted = formatDuration(data.duration || 3);
    
    // Генерируем волновую форму
    const waveform = data.waveform || generateWaveform(data.duration || 3);
    const waveformHtml = generateWaveformHtml(waveform);
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message-row ${isOwn ? 'sent' : ''}`;
    messageDiv.dataset.messageId = data.id;
    
    messageDiv.innerHTML = `
        ${!isOwn ? `
            <img src="${data.avatar || generateAvatar(data.senderName)}" 
                 class="message-avatar" 
                 alt="${data.senderName}"
                 style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid var(--primary-color);">
        ` : ''}
        
        <div class="message-bubble" style="min-width: 200px; max-width: 400px; padding: 12px 16px;">
            ${!isOwn ? `
                <div class="message-sender" style="font-weight:600; margin-bottom:8px; font-size:14px; color: var(--text-light);">
                    ${data.senderName}
                </div>
            ` : ''}
            
            <div class="voice-message-telegram" onclick="playVoiceMessage('${data.id}', '${data.audioUrl}', this)"
                 style="display: flex; align-items: center; gap: 12px; padding: 10px 14px; background: ${isOwn ? 'rgba(255,255,255,0.2)' : 'rgba(102, 126, 234, 0.1)'}; 
                        border-radius: 20px; cursor: pointer; border: 1px solid ${isOwn ? 'rgba(255,255,255,0.3)' : 'rgba(102, 126, 234, 0.2)'}; 
                        transition: all 0.3s; position: relative;">
                
                <button class="voice-play-btn-telegram" id="voiceBtn_${data.id}" 
                        style="background: ${isOwn ? 'white' : 'var(--primary-color)'}; 
                               color: ${isOwn ? 'var(--primary-color)' : 'white'}; 
                               border: none; width: 36px; height: 36px; border-radius: 50%; 
                               font-size: 14px; cursor: pointer; display: flex; align-items: center; 
                               justify-content: center; flex-shrink: 0; position: relative; z-index: 2;">
                    ▶️
                </button>
                
                <div class="voice-waveform-telegram" style="flex: 1; height: 24px; position: relative; display: flex; align-items: center; gap: 2px;">
                    ${waveformHtml}
                </div>
                
                <div class="voice-duration-telegram" style="font-size: 13px; color: ${isOwn ? 'rgba(255,255,255,0.9)' : 'var(--text-light)'}; 
                     min-width: 35px; text-align: center; font-weight: 600; font-family: 'SF Mono', monospace;">
                    ${durationFormatted}
                </div>
            </div>
            
            <div class="message-time" style="margin-top: 10px; font-size: 11px; color: ${isOwn ? 'rgba(255,255,255,0.7)' : '#666'}; text-align: right;">
                ${time}
            </div>
        </div>
        
        ${isOwn ? `
            <img src="${window.currentUser.avatar || generateAvatar(window.currentUser.username)}" 
                 class="message-avatar" 
                 alt="Вы"
                 style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid var(--primary-color);">
        ` : ''}
    `;
    
    container.appendChild(messageDiv);
}

// ГЕНЕРИРОВАТЬ HTML ДЛЯ ВОЛНОВОЙ ФОРМЫ
function generateWaveformHtml(waveform) {
    let html = '';
    const maxHeight = Math.max(...waveform);
    
    waveform.forEach((height, index) => {
        const normalizedHeight = (height / maxHeight) * 24;
        const barHeight = Math.max(4, normalizedHeight);
        const opacity = 0.4 + (height / maxHeight) * 0.6;
        
        html += `
            <div style="width: 2px; height: ${barHeight}px; background: currentColor; 
                        border-radius: 1px; opacity: ${opacity}; transition: height 0.3s ease;">
            </div>
        `;
    });
    
    return html;
}

// ФОРМАТИРОВАНИЕ ДЛИТЕЛЬНОСТИ
function formatDuration(seconds) {
    if (seconds < 60) {
        return `${seconds}"`;
    } else {
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
}

// ВОСПРОИЗВЕСТИ ГОЛОСОВОЕ СООБЩЕНИЕ - УЛУЧШЕННАЯ ВЕРСИЯ
function playVoiceMessage(messageId, audioUrl, voiceElement) {
    console.log('▶️ Воспроизведение голосового сообщения:', messageId);
    
    if (!audioUrl) {
        showNotification('Аудио не доступно', 'error');
        return;
    }
    
    // Останавливаем текущее воспроизведение
    if (currentVoiceMessageAudio) {
        currentVoiceMessageAudio.pause();
        const prevBtn = document.querySelector('.voice-play-btn-telegram.playing');
        if (prevBtn) {
            prevBtn.classList.remove('playing');
            prevBtn.innerHTML = '▶️';
        }
        
        // Останавливаем анимацию волновой формы
        const prevWaveform = document.querySelector('.voice-waveform-telegram.playing');
        if (prevWaveform) {
            prevWaveform.classList.remove('playing');
        }
    }
    
    const audio = new Audio(audioUrl);
    currentVoiceMessageAudio = audio;
    
    const playBtn = document.getElementById(`voiceBtn_${messageId}`);
    const voiceMessage = voiceElement || document.querySelector(`[data-message-id="${messageId}"] .voice-message-telegram`);
    const waveform = voiceMessage ? voiceMessage.querySelector('.voice-waveform-telegram') : null;
    
    if (playBtn) {
        playBtn.classList.add('playing');
        playBtn.innerHTML = '⏸️';
    }
    
    if (waveform) {
        waveform.classList.add('playing');
        
        // Анимация волновой формы во время воспроизведения
        const bars = waveform.querySelectorAll('div');
        bars.forEach((bar, index) => {
            bar.style.animation = `wavePulse ${0.5 + Math.random() * 1}s infinite ${index * 0.05}s`;
        });
    }
    
    audio.onended = () => {
        console.log('⏹️ Воспроизведение завершено');
        if (playBtn) {
            playBtn.classList.remove('playing');
            playBtn.innerHTML = '▶️';
        }
        if (waveform) {
            waveform.classList.remove('playing');
            const bars = waveform.querySelectorAll('div');
            bars.forEach(bar => {
                bar.style.animation = '';
            });
        }
        currentVoiceMessageAudio = null;
    };
    
    audio.onerror = (err) => {
        console.error('❌ Ошибка воспроизведения:', err);
        showNotification('Не удалось воспроизвести сообщение', 'error');
        
        if (playBtn) {
            playBtn.classList.remove('playing');
            playBtn.innerHTML = '▶️';
        }
        if (waveform) {
            waveform.classList.remove('playing');
        }
        currentVoiceMessageAudio = null;
    };
    
    audio.onpause = () => {
        if (playBtn) {
            playBtn.classList.remove('playing');
            playBtn.innerHTML = '▶️';
        }
        if (waveform) {
            waveform.classList.remove('playing');
            const bars = waveform.querySelectorAll('div');
            bars.forEach(bar => {
                bar.style.animation = '';
            });
        }
    };
    
    audio.ontimeupdate = () => {
        if (waveform && audio.duration) {
            const progress = (audio.currentTime / audio.duration) * 100;
            // Можно добавить визуализацию прогресса если нужно
        }
    };
    
    // Клик по кнопке для паузы
    if (playBtn) {
        const originalOnClick = playBtn.onclick;
        playBtn.onclick = (e) => {
            e.stopPropagation();
            if (audio.paused) {
                audio.play();
                playBtn.classList.add('playing');
                playBtn.innerHTML = '⏸️';
                if (waveform) {
                    waveform.classList.add('playing');
                }
            } else {
                audio.pause();
                playBtn.classList.remove('playing');
                playBtn.innerHTML = '▶️';
                if (waveform) {
                    waveform.classList.remove('playing');
                }
            }
        };
    }
    
    // Добавляем стили для анимации волновой формы
    const style = document.createElement('style');
    style.textContent = `
        @keyframes wavePulse {
            0%, 100% { opacity: 0.4; transform: scaleY(0.8); }
            50% { opacity: 1; transform: scaleY(1.2); }
        }
    `;
    document.head.appendChild(style);
    
    audio.play().catch(err => {
        console.error('❌ Ошибка запуска аудио:', err);
        showNotification('Не удалось начать воспроизведение', 'error');
        
        if (playBtn) {
            playBtn.classList.remove('playing');
            playBtn.innerHTML = '▶️';
        }
        currentVoiceMessageAudio = null;
    });
}

// ОСТАНОВИТЬ ВОСПРОИЗВЕДЕНИЕ
function stopVoicePlayback() {
    if (currentVoiceMessageAudio) {
        currentVoiceMessageAudio.pause();
        currentVoiceMessageAudio = null;
        
        const playingBtn = document.querySelector('.voice-play-btn-telegram.playing');
        if (playingBtn) {
            playingBtn.classList.remove('playing');
            playingBtn.innerHTML = '▶️';
        }
        
        const playingWaveform = document.querySelector('.voice-waveform-telegram.playing');
        if (playingWaveform) {
            playingWaveform.classList.remove('playing');
        }
    }
}

// ВОСПРОИЗВЕСТИ ЗВУК ОТПРАВКИ
function playSendSound() {
    try {
        // Создаем короткий звук отправки
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
    } catch (e) {
        console.log('Не удалось воспроизвести звук отправки');
    }
}

// ================= ГОЛОСОВОЙ СТАТУС В ПРОФИЛЕ - УЛУЧШЕННЫЙ =================

// ЗАПИСАТЬ ГОЛОСОВОЙ СТАТУС (3 секунды максимум) - УЛУЧШЕННАЯ ВЕРСИЯ
function recordVoiceStatus() {
    console.log('🎤 Запись голосового статуса');
    
    const btn = document.getElementById('profileVoiceBtn');
    const btnText = document.getElementById('voiceBtnText');
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showNotification('Ваш браузер не поддерживает запись аудио', 'error');
        return;
    }
    
    if (btn && btnText) {
        btn.disabled = true;
        btnText.textContent = 'Запись...';
        btn.classList.add('recording');
    }
    
    showNotification('Запись голосового статуса... Говорите в течение 3 секунд!', 'info');
    
    navigator.mediaDevices.getUserMedia({ 
        audio: {
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 44100,
            channelCount: 1
        }
    })
    .then(stream => {
        console.log('🎤 Микрофон доступен для статуса');
        
        try {
            const recorder = new MediaRecorder(stream, {
                mimeType: 'audio/webm;codecs=opus'
            });
            
            const chunks = [];
            let recordingTime = 0;
            
            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunks.push(event.data);
                }
            };
            
            recorder.onstop = () => {
                const audioBlob = new Blob(chunks, { type: 'audio/webm' });
                const audioUrl = URL.createObjectURL(audioBlob);
                
                // Сохраняем голосовой статус
                saveVoiceStatus(audioUrl, audioBlob, recordingTime);
                
                // Останавливаем поток
                stream.getTracks().forEach(track => track.stop());
                
                // Обновляем интерфейс
                if (btn && btnText) {
                    btnText.textContent = 'Обновить голосовой статус';
                    btn.disabled = false;
                    btn.classList.remove('recording');
                }
                
                showNotification('Голосовой статус сохранен!', 'success');
            };
            
            recorder.onerror = (event) => {
                console.error('❌ Ошибка записи статуса:', event.error);
                showNotification('Ошибка записи голосового статуса', 'error');
                
                stream.getTracks().forEach(track => track.stop());
                
                if (btn && btnText) {
                    btnText.textContent = 'Записать голосовой статус';
                    btn.disabled = false;
                    btn.classList.remove('recording');
                }
            };
            
            // Начинаем запись
            recorder.start();
            recordingTime = Date.now();
            
            // Автоматическая остановка через 3 секунды
            setTimeout(() => {
                if (recorder.state === 'recording') {
                    recorder.stop();
                }
            }, 3000);
            
        } catch (error) {
            console.error('❌ Ошибка создания MediaRecorder для статуса:', error);
            showNotification('Ошибка инициализации записи', 'error');
            stream.getTracks().forEach(track => track.stop());
            
            if (btn && btnText) {
                btnText.textContent = 'Записать голосовой статус';
                btn.disabled = false;
                btn.classList.remove('recording');
            }
        }
    })
    .catch(err => {
        console.error('❌ Ошибка доступа к микрофону для статуса:', err);
        showNotification('Не удалось получить доступ к микрофону', 'error');
        
        if (btn && btnText) {
            btnText.textContent = 'Записать голосовой статус';
            btn.disabled = false;
            btn.classList.remove('recording');
        }
    });
}

// СОХРАНИТЬ ГОЛОСОВОЙ СТАТУС - УЛУЧШЕННАЯ ВЕРСИЯ
function saveVoiceStatus(audioUrl, audioBlob, recordingTime) {
    if (!window.currentUser) return;
    
    // Устанавливаем время истечения (8 часов)
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    const duration = Math.round((Date.now() - recordingTime) / 1000);
    
    window.currentUser.voiceStatus = {
        audioUrl: audioUrl,
        expiresAt: expiresAt,
        createdAt: new Date().toISOString(),
        listened: false,
        duration: Math.min(3, duration),
        waveform: generateWaveform(Math.min(3, duration))
    };
    
    // Сохраняем пользователя
    if (typeof saveCurrentUser === 'function') {
        saveCurrentUser();
    }
    
    // Обновляем индикаторы голосового статуса
    updateVoiceStatusIndicators(true);
    
    // Обновляем секцию голосового статуса
    updateVoiceStatusSection();
    
    // Отправляем на сервер
    if (window.socket && window.socket.connected) {
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1];
            
            window.socket.emit('voice_status', {
                userId: window.currentUser.id,
                userName: window.currentUser.username,
                audioData: base64Audio,
                expiresAt: expiresAt,
                duration: Math.min(3, duration)
            });
        };
        reader.readAsDataURL(audioBlob);
    }
}

// ОБНОВИТЬ СЕКЦИЮ ГОЛОСОВОГО СТАТУСА
function updateVoiceStatusSection() {
    const audioContainer = document.getElementById('voiceStatusAudio');
    const profileVoiceBtn = document.getElementById('profileVoiceBtn');
    const voiceBtnText = document.getElementById('voiceBtnText');
    
    if (!audioContainer || !profileVoiceBtn || !voiceBtnText) return;
    
    audioContainer.innerHTML = '';
    
    if (window.currentUser.voiceStatus) {
        const expiresAt = new Date(window.currentUser.voiceStatus.expiresAt);
        const now = new Date();
        const hoursLeft = Math.max(0, Math.floor((expiresAt - now) / (1000 * 60 * 60)));
        const minutesLeft = Math.max(0, Math.floor((expiresAt - now) / (1000 * 60)) % 60);
        
        let timeLeftText = '';
        if (hoursLeft > 0) {
            timeLeftText = `${hoursLeft} час`;
            if (hoursLeft > 1 && hoursLeft < 5) timeLeftText += 'а';
            else if (hoursLeft >= 5) timeLeftText += 'ов';
        } else if (minutesLeft > 0) {
            timeLeftText = `${minutesLeft} мин`;
            if (minutesLeft > 1 && minutesLeft < 5) timeLeftText += 'ы';
            else if (minutesLeft >= 5) timeLeftText += 'ут';
        } else {
            timeLeftText = 'менее минуты';
        }
        
        const waveformHtml = window.currentUser.voiceStatus.waveform ? 
            generateWaveformHtml(window.currentUser.voiceStatus.waveform) : '';
        
        audioContainer.innerHTML = `
            <div style="margin-top: 15px;">
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
                    <button onclick="playVoiceStatusFromButton()" 
                            style="background: var(--primary-color); color: white; border: none; 
                                   width: 40px; height: 40px; border-radius: 50%; font-size: 16px; 
                                   cursor: pointer; display: flex; align-items: center; justify-content: center;
                                   transition: all 0.3s;" id="playVoiceStatusBtn">
                        ▶️
                    </button>
                    <div style="flex: 1;">
                        <div style="font-weight: 600; font-size: 14px; color: var(--text-light);">
                            Голосовой статус ${window.currentUser.voiceStatus.listened ? '(прослушан)' : ''}
                        </div>
                        <div style="font-size: 12px; color: #666;">
                            Истекает через ${timeLeftText}
                        </div>
                    </div>
                </div>
                ${waveformHtml ? `
                <div style="margin: 10px 0; height: 20px; display: flex; align-items: center; gap: 1px; justify-content: center;">
                    ${waveformHtml}
                </div>
                ` : ''}
                <div class="voice-status-actions" style="display: flex; gap: 10px; margin-top: 15px;">
                    <button onclick="playVoiceStatusFromButton()" class="voice-status-small-btn">
                        <span>▶️</span>
                        <span>Прослушать</span>
                    </button>
                    <button onclick="deleteVoiceStatus()" class="voice-status-small-btn" style="background: #f87171; color: white; border-color: #f87171;">
                        <span>🗑️</span>
                        <span>Удалить</span>
                    </button>
                </div>
            </div>
        `;
        
        voiceBtnText.textContent = 'Обновить голосовой статус';
    } else {
        voiceBtnText.textContent = 'Записать голосовой статус';
    }
}

// ПРОСЛУШАТЬ ГОЛОСОВОЙ СТАТУС ИЗ КНОПКИ
function playVoiceStatusFromButton() {
    if (!window.currentUser || !window.currentUser.voiceStatus || !window.currentUser.voiceStatus.audioUrl) {
        showNotification('Нет голосового статуса', 'info');
        return;
    }
    
    const audioUrl = window.currentUser.voiceStatus.audioUrl;
    const button = document.querySelector('#voiceStatusAudio button');
    
    if (button) {
        button.innerHTML = '⏸️';
        button.onclick = () => {
            // Здесь будет логика паузы, но для простоты перезапускаем
            playVoiceStatusFromButton();
        };
    }
    
    const audio = new Audio(audioUrl);
    
    audio.onended = () => {
        if (button) {
            button.innerHTML = '▶️';
            button.onclick = () => playVoiceStatusFromButton();
        }
        
        // Помечаем как прослушанный
        if (window.currentUser.voiceStatus) {
            window.currentUser.voiceStatus.listened = true;
            saveCurrentUser();
            updateVoiceStatusSection();
            updateVoiceStatusIndicators(true, true);
        }
    };
    
    audio.onerror = (err) => {
        console.error('❌ Ошибка воспроизведения статуса:', err);
        showNotification('Не удалось воспроизвести статус', 'error');
        
        if (button) {
            button.innerHTML = '▶️';
            button.onclick = () => playVoiceStatusFromButton();
        }
    };
    
    audio.play().catch(err => {
        console.error('❌ Ошибка запуска аудио:', err);
        showNotification('Не удалось начать воспроизведение', 'error');
        
        if (button) {
            button.innerHTML = '▶️';
            button.onclick = () => playVoiceStatusFromButton();
        }
    });
}

// УДАЛИТЬ ГОЛОСОВОЙ СТАТУС
function deleteVoiceStatus() {
    if (window.currentUser && window.currentUser.voiceStatus) {
        delete window.currentUser.voiceStatus;
        
        // Сохраняем пользователя
        if (typeof saveCurrentUser === 'function') {
            saveCurrentUser();
        }
        
        // Обновляем индикаторы
        updateVoiceStatusIndicators(false);
        
        // Обновляем секцию
        updateVoiceStatusSection();
        
        showNotification('Голосовой статус удален', 'info');
    }
}

// ОБНОВИТЬ ИНДИКАТОРЫ ГОЛОСОВОГО СТАТУСА
function updateVoiceStatusIndicators(hasStatus = false, isListened = false) {
    if (!window.currentUser) return;
    
    // Обновляем аватарки везде
    const elements = [
        document.getElementById('userAvatarSidebar'),
        document.querySelector('.avatar-wrapper'),
        document.getElementById('profileAvatar')
    ];
    
    elements.forEach(element => {
        if (element) {
            element.classList.remove('has-voice-status', 'voice-status-played');
            
            if (hasStatus) {
                if (isListened) {
                    element.classList.add('voice-status-played');
                } else {
                    element.classList.add('has-voice-status');
                }
            }
        }
    });
}

// ПРОВЕРИТЬ ИСТЕЧЕНИЕ ГОЛОСОВОГО СТАТУСА
function checkVoiceStatusExpiry() {
    if (!window.currentUser || !window.currentUser.voiceStatus) return;
    
    const expiresAt = new Date(window.currentUser.voiceStatus.expiresAt);
    const now = new Date();
    
    if (now > expiresAt) {
        // Статус истек
        delete window.currentUser.voiceStatus;
        
        if (typeof saveCurrentUser === 'function') {
            saveCurrentUser();
        }
        
        updateVoiceStatusIndicators(false);
        updateVoiceStatusSection();
        
        showNotification('Голосовой статус истек', 'info');
    }
}

// НАСТРОЙКА АВАТАРКИ ДЛЯ ДВОЙНОГО КЛИКА
function setupAvatarDoubleClick() {
    const profileAvatar = document.getElementById('profileAvatar');
    const avatarWrapper = document.querySelector('.avatar-wrapper');
    
    if (profileAvatar && avatarWrapper) {
        let clickCount = 0;
        let clickTimer = null;
        
        const handleAvatarClick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            clickCount++;
            
            if (clickCount === 1) {
                // Одинарный клик
                clickTimer = setTimeout(() => {
                    if (window.currentUser && window.currentUser.voiceStatus) {
                        // Воспроизводим голосовой статус
                        playVoiceStatusFromAvatar();
                    } else {
                        // Меняем аватар
                        changeAvatar();
                    }
                    clickCount = 0;
                }, 300);
            } else if (clickCount === 2) {
                // Двойной клик
                clearTimeout(clickTimer);
                changeAvatar();
                clickCount = 0;
            }
        };
        
        profileAvatar.onclick = handleAvatarClick;
        avatarWrapper.onclick = handleAvatarClick;
    }
}

// ПРОСЛУШАТЬ ГОЛОСОВОЙ СТАТУС ИЗ АВАТАРКИ
function playVoiceStatusFromAvatar() {
    if (!window.currentUser || !window.currentUser.voiceStatus || !window.currentUser.voiceStatus.audioUrl) {
        showNotification('Нет голосового статуса', 'info');
        return;
    }
    
    const audioUrl = window.currentUser.voiceStatus.audioUrl;
    const audio = new Audio(audioUrl);
    
    // Показываем уведомление
    showNotification('Воспроизводится голосовой статус...', 'info');
    
    audio.onended = () => {
        // Помечаем как прослушанный
        if (window.currentUser.voiceStatus) {
            window.currentUser.voiceStatus.listened = true;
            saveCurrentUser();
            updateVoiceStatusSection();
            updateVoiceStatusIndicators(true, true);
        }
    };
    
    audio.onerror = (err) => {
        console.error('❌ Ошибка воспроизведения статуса из аватарки:', err);
        showNotification('Не удалось воспроизвести статус', 'error');
    };
    
    audio.play().catch(err => {
        console.error('❌ Ошибка запуска аудио:', err);
        showNotification('Не удалось начать воспроизведение', 'error');
    });
}

// ИНИЦИАЛИЗАЦИЯ
document.addEventListener('DOMContentLoaded', () => {
    console.log('🎧 Инициализация модуля голосовых сообщений');
    
    // Настраиваем кнопку записи (Telegram стиль)
    const voiceBtn = document.querySelector('.voice-record-btn');
    if (voiceBtn) {
        // Убрать старые обработчики
        voiceBtn.onmousedown = null;
        voiceBtn.onmouseup = null;
        voiceBtn.ontouchstart = null;
        voiceBtn.ontouchend = null;
        
        // Новые обработчики (удерживание)
        voiceBtn.addEventListener('mousedown', startVoiceRecording);
        voiceBtn.addEventListener('mouseup', stopVoiceRecording);
        voiceBtn.addEventListener('mouseleave', stopVoiceRecording);
        
        // Для тач-устройств
        voiceBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            startVoiceRecording();
        });
        
        voiceBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            stopVoiceRecording();
        });
        
        // Текст подсказки
        voiceBtn.title = 'Записать голосовое сообщение (удерживайте)';
        
        console.log('✅ Кнопка голосового сообщения инициализирована');
    }
    
    // Настраиваем двойной клик на аватарке
    setTimeout(() => {
        setupAvatarDoubleClick();
    }, 1000);
    
    // Проверяем голосовой статус при загрузке
    setTimeout(() => {
        if (window.currentUser && window.currentUser.voiceStatus) {
            const isListened = window.currentUser.voiceStatus.listened || false;
            updateVoiceStatusIndicators(true, isListened);
        }
        
        // Проверяем истечение срока
        checkVoiceStatusExpiry();
    }, 1000);
    
    console.log('✅ Модуль голосовых сообщений готов (Telegram стиль)');
});

// ЭКСПОРТИРУЕМ ВСЕ ФУНКЦИИ
window.startVoiceRecording = startVoiceRecording;
window.stopVoiceRecording = stopVoiceRecording;
window.cancelVoiceRecording = cancelVoiceRecording;
window.playVoiceMessage = playVoiceMessage;
window.stopVoicePlayback = stopVoicePlayback;
window.recordVoiceStatus = recordVoiceStatus;
window.playVoiceStatusFromButton = playVoiceStatusFromButton;
window.playVoiceStatusFromAvatar = playVoiceStatusFromAvatar;
window.deleteVoiceStatus = deleteVoiceStatus;
window.updateVoiceStatusIndicators = updateVoiceStatusIndicators;
window.checkVoiceStatusExpiry = checkVoiceStatusExpiry;
window.displayVoiceMessageTelegramStyle = displayVoiceMessageTelegramStyle;

console.log('✅ Полный модуль голосовых сообщений загружен (Telegram стиль)');