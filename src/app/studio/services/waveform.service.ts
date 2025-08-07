import { Injectable } from '@angular/core';

/**
 * Professional Waveform Service
 * Generates and manages audio waveforms using Web Audio API
 */
@Injectable({
  providedIn: 'root'
})
export class WaveformService {
  private audioContext: AudioContext | null = null;
  private waveformCache = new Map<string, number[]>();

  constructor() {
    this.initializeAudioContext();
  }

  /**
   * Initialize Web Audio API context
   */
  private initializeAudioContext(): void {
    try {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch (error) {
      console.error('Web Audio API not supported:', error);
    }
  }

  /**
   * Generate waveform data from audio file
   */
  async generateWaveform(audioUrl: string, samples: number = 200): Promise<number[]> {
    // Check cache first
    const cacheKey = `${audioUrl}_${samples}`;
    if (this.waveformCache.has(cacheKey)) {
      return this.waveformCache.get(cacheKey)!;
    }

    if (!this.audioContext) {
      throw new Error('Audio context not available');
    }

    try {
      // Fetch audio file
      const response = await fetch(audioUrl);
      const arrayBuffer = await response.arrayBuffer();
      
      // Decode audio data
      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      
      // Generate waveform data
      const waveformData = this.extractWaveformData(audioBuffer, samples);
      
      // Cache the result
      this.waveformCache.set(cacheKey, waveformData);
      
      return waveformData;
    } catch (error) {
      console.error('Error generating waveform:', error);
      // Return fallback waveform data
      return this.generateFallbackWaveform(samples);
    }
  }

  /**
   * Extract waveform data from audio buffer
   */
  private extractWaveformData(audioBuffer: AudioBuffer, samples: number): number[] {
    const channelData = audioBuffer.getChannelData(0); // Use first channel
    const blockSize = Math.floor(channelData.length / samples);
    const waveformData: number[] = [];

    for (let i = 0; i < samples; i++) {
      const start = i * blockSize;
      const end = Math.min(start + blockSize, channelData.length);
      
      // Calculate RMS (Root Mean Square) for this block
      let sum = 0;
      for (let j = start; j < end; j++) {
        sum += channelData[j] * channelData[j];
      }
      
      const rms = Math.sqrt(sum / (end - start));
      waveformData.push(rms);
    }

    // Normalize to 0-1 range
    const maxValue = Math.max(...waveformData);
    if (maxValue > 0) {
      return waveformData.map(value => value / maxValue);
    }

    return waveformData;
  }

  /**
   * Generate fallback waveform data when audio processing fails
   */
  private generateFallbackWaveform(samples: number): number[] {
    const waveformData: number[] = [];
    
    for (let i = 0; i < samples; i++) {
      // Generate pseudo-random waveform that looks realistic
      const baseHeight = 0.3 + Math.random() * 0.4;
      const variation = Math.sin(i * 0.1) * 0.2;
      waveformData.push(Math.max(0, Math.min(1, baseHeight + variation)));
    }
    
    return waveformData;
  }

  /**
   * Generate waveform from video element (extract audio)
   */
  async generateWaveformFromVideo(videoElement: HTMLVideoElement, samples: number = 200): Promise<number[]> {
    if (!this.audioContext) {
      return this.generateFallbackWaveform(samples);
    }

    try {
      // Create media element source
      const source = this.audioContext.createMediaElementSource(videoElement);
      const analyser = this.audioContext.createAnalyser();
      
      // Configure analyser
      analyser.fftSize = 2048;
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      
      // Connect nodes
      source.connect(analyser);
      analyser.connect(this.audioContext.destination);
      
      // Collect audio data over time
      const waveformData: number[] = [];
      const collectData = () => {
        analyser.getByteFrequencyData(dataArray);
        
        // Calculate average amplitude
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength / 255; // Normalize to 0-1
        waveformData.push(average);
        
        if (waveformData.length < samples) {
          requestAnimationFrame(collectData);
        }
      };
      
      collectData();
      
      // Wait for data collection to complete
      return new Promise((resolve) => {
        const checkComplete = () => {
          if (waveformData.length >= samples) {
            resolve(waveformData);
          } else {
            setTimeout(checkComplete, 100);
          }
        };
        checkComplete();
      });
      
    } catch (error) {
      console.error('Error generating waveform from video:', error);
      return this.generateFallbackWaveform(samples);
    }
  }

  /**
   * Create visual waveform SVG
   */
  createWaveformSVG(waveformData: number[], width: number, height: number): string {
    if (!waveformData.length) return '';

    const barWidth = width / waveformData.length;
    let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
    
    waveformData.forEach((value, index) => {
      const barHeight = value * height * 0.8; // Use 80% of height
      const x = index * barWidth;
      const y = (height - barHeight) / 2;
      
      svg += `<rect x="${x}" y="${y}" width="${barWidth * 0.8}" height="${barHeight}" 
               fill="rgba(74, 144, 226, 0.8)" rx="1"/>`;
    });
    
    svg += '</svg>';
    return svg;
  }

  /**
   * Create waveform canvas
   */
  drawWaveformOnCanvas(
    canvas: HTMLCanvasElement, 
    waveformData: number[], 
    color: string = '#4a90e2',
    backgroundColor: string = 'transparent'
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx || !waveformData.length) return;

    const width = canvas.width;
    const height = canvas.height;
    
    // Clear canvas
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    
    // Draw waveform
    ctx.fillStyle = color;
    const barWidth = width / waveformData.length;
    
    waveformData.forEach((value, index) => {
      const barHeight = value * height * 0.8;
      const x = index * barWidth;
      const y = (height - barHeight) / 2;
      
      ctx.fillRect(x, y, barWidth * 0.8, barHeight);
    });
  }

  /**
   * Get time position from waveform click
   */
  getTimeFromWaveformPosition(
    clickX: number, 
    waveformWidth: number, 
    duration: number
  ): number {
    const percentage = clickX / waveformWidth;
    return percentage * duration;
  }

  /**
   * Get waveform position from time
   */
  getWaveformPositionFromTime(
    time: number, 
    duration: number, 
    waveformWidth: number
  ): number {
    if (duration === 0) return 0;
    const percentage = time / duration;
    return percentage * waveformWidth;
  }

  /**
   * Clear waveform cache
   */
  clearCache(): void {
    this.waveformCache.clear();
  }

  /**
   * Get cached waveform if available
   */
  getCachedWaveform(audioUrl: string, samples: number = 200): number[] | null {
    const cacheKey = `${audioUrl}_${samples}`;
    return this.waveformCache.get(cacheKey) || null;
  }

  /**
   * Preload waveform data
   */
  async preloadWaveform(audioUrl: string, samples: number = 200): Promise<void> {
    try {
      await this.generateWaveform(audioUrl, samples);
    } catch (error) {
      console.error('Error preloading waveform:', error);
    }
  }
}
