import { Component, OnInit, OnChanges, AfterViewInit, Input, Output, EventEmitter, ViewChild, ElementRef, OnDestroy, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

/**
 * Professional Video Preview Component
 * Full-featured preview with Play/Pause, frame navigation, volume control, and fullscreen
 */
@Component({
  selector: 'app-video-preview',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './video-preview.component.html',
  styleUrls: ['./video-preview.component.css']
})
export class VideoPreviewComponent implements OnInit, OnChanges, AfterViewInit, OnDestroy {
  @ViewChild('videoElement', { static: false }) videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('previewContainer', { static: false }) previewContainer!: ElementRef<HTMLDivElement>;
  
  @Input() currentTime = 0;
  @Input() duration = 0;
  @Input() videoSrc = '';
  @Input() isPlaying = false;
  
  @Output() timeChanged = new EventEmitter<number>();
  @Output() playStateChanged = new EventEmitter<boolean>();
  @Output() durationChanged = new EventEmitter<number>();
  @Output() videoEnded = new EventEmitter<void>();

  // Video state
  videoState = {
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false,
    playbackRate: 1,
    buffered: 0,
    isLoading: false,
    hasError: false,
    errorMessage: ''
  };

  // UI state
  uiState = {
    showControls: true,
    isFullscreen: false,
    isDraggingSeeker: false,
    isDraggingVolume: false,
    controlsTimeout: null as any,
    lastMouseMove: 0
  };

  // Playback rates
  playbackRates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  
  // Frame rate for frame stepping
  frameRate = 30;

  ngOnInit(): void {
    this.setupKeyboardShortcuts();
    this.setupFullscreenListener();
  }

  ngAfterViewInit(): void {
    // Initialize video element after view is ready
    if (this.videoSrc && this.videoElement) {
      setTimeout(() => {
        this.loadVideo(this.videoSrc);
      }, 100);
    }
  }

  ngOnDestroy(): void {
    this.clearControlsTimeout();
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
  }

  /**
   * Setup keyboard shortcuts for video control
   */
  private setupKeyboardShortcuts(): void {
    document.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLInputElement) return;
      
      switch (event.code) {
        case 'Space':
          event.preventDefault();
          this.togglePlayPause();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          this.previousFrame();
          break;
        case 'ArrowRight':
          event.preventDefault();
          this.nextFrame();
          break;
        case 'KeyF':
          event.preventDefault();
          this.toggleFullscreen();
          break;
        case 'KeyM':
          event.preventDefault();
          this.toggleMute();
          break;
      }
    });
  }

  /**
   * Setup fullscreen change listener
   */
  private setupFullscreenListener(): void {
    document.addEventListener('fullscreenchange', this.onFullscreenChange.bind(this));
  }

  /**
   * Handle fullscreen change
   */
  private onFullscreenChange(): void {
    this.uiState.isFullscreen = !!document.fullscreenElement;
  }

  /**
   * Load video source
   */
  loadVideo(src: string): void {
    if (!src || !this.videoElement) {
      console.log('Cannot load video: missing src or video element');
      return;
    }

    console.log('Loading video:', src);
    this.videoState.isLoading = true;
    this.videoState.hasError = false;
    this.videoState.errorMessage = '';

    const video = this.videoElement.nativeElement;

    // Reset video state
    video.currentTime = 0;
    this.videoState.currentTime = 0;
    this.videoState.duration = 0;

    // Set source and load
    video.src = src;
    video.load();

    // Try to play a small amount to ensure it's working
    video.addEventListener('canplay', () => {
      console.log('Video can play:', src);
    }, { once: true });
  }

  /**
   * Watch for videoSrc input changes
   */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['videoSrc'] && this.videoSrc && this.videoElement) {
      console.log('Video source changed:', this.videoSrc);
      this.loadVideo(this.videoSrc);
    }
  }

  /**
   * Video event handlers
   */
  onVideoLoadStart(): void {
    this.videoState.isLoading = true;
    this.videoState.hasError = false;
  }

  onVideoLoadedMetadata(): void {
    const video = this.videoElement.nativeElement;
    this.videoState.duration = video.duration;
    this.videoState.isLoading = false;
    this.durationChanged.emit(video.duration);
  }

  onVideoTimeUpdate(): void {
    if (!this.uiState.isDraggingSeeker) {
      const video = this.videoElement.nativeElement;
      this.videoState.currentTime = video.currentTime;
      this.timeChanged.emit(video.currentTime);
    }
  }

  onVideoProgress(): void {
    const video = this.videoElement.nativeElement;
    if (video.buffered.length > 0) {
      this.videoState.buffered = video.buffered.end(video.buffered.length - 1);
    }
  }

  onVideoError(event: Event): void {
    this.videoState.isLoading = false;
    this.videoState.hasError = true;

    const video = event.target as HTMLVideoElement;
    const error = video.error;

    if (error) {
      switch (error.code) {
        case MediaError.MEDIA_ERR_ABORTED:
          this.videoState.errorMessage = 'Video loading was aborted';
          break;
        case MediaError.MEDIA_ERR_NETWORK:
          this.videoState.errorMessage = 'Network error occurred while loading video';
          break;
        case MediaError.MEDIA_ERR_DECODE:
          this.videoState.errorMessage = 'Video format not supported';
          break;
        case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
          this.videoState.errorMessage = 'Video source not supported';
          break;
        default:
          this.videoState.errorMessage = 'Unknown video error occurred';
      }
    } else {
      this.videoState.errorMessage = 'Failed to load video';
    }

    console.error('Video error:', this.videoState.errorMessage, event);
  }

  onVideoEnded(): void {
    console.log('🎬 VIDEO PREVIEW: Video ended');
    this.playStateChanged.emit(false);
    this.videoEnded.emit();
  }

  /**
   * Playback controls
   */
  togglePlayPause(): void {
    const video = this.videoElement.nativeElement;
    if (video.paused) {
      video.play().then(() => {
        this.playStateChanged.emit(true);
      }).catch(error => {
        console.error('Play failed:', error);
      });
    } else {
      video.pause();
      this.playStateChanged.emit(false);
    }
  }

  seekToTime(time: number): void {
    const video = this.videoElement.nativeElement;
    video.currentTime = Math.max(0, Math.min(time, this.videoState.duration));
  }

  seekToPercentage(percentage: number): void {
    const time = (percentage / 100) * this.videoState.duration;
    this.seekToTime(time);
  }

  previousFrame(): void {
    const frameTime = 1 / this.frameRate;
    this.seekToTime(this.videoState.currentTime - frameTime);
  }

  nextFrame(): void {
    const frameTime = 1 / this.frameRate;
    this.seekToTime(this.videoState.currentTime + frameTime);
  }

  goToStart(): void {
    this.seekToTime(0);
  }

  goToEnd(): void {
    this.seekToTime(this.videoState.duration);
  }

  /**
   * Volume controls
   */
  setVolume(volume: number): void {
    const video = this.videoElement.nativeElement;
    this.videoState.volume = Math.max(0, Math.min(1, volume));
    video.volume = this.videoState.volume;
    
    if (this.videoState.volume > 0 && this.videoState.muted) {
      this.videoState.muted = false;
      video.muted = false;
    }
  }

  toggleMute(): void {
    const video = this.videoElement.nativeElement;
    this.videoState.muted = !this.videoState.muted;
    video.muted = this.videoState.muted;
  }

  /**
   * Playback rate controls
   */
  setPlaybackRate(rate: number): void {
    const video = this.videoElement.nativeElement;
    this.videoState.playbackRate = rate;
    video.playbackRate = rate;
  }

  /**
   * Fullscreen controls
   */
  toggleFullscreen(): void {
    if (!document.fullscreenElement) {
      this.previewContainer.nativeElement.requestFullscreen().catch(err => {
        console.error('Fullscreen failed:', err);
      });
    } else {
      document.exitFullscreen();
    }
  }

  /**
   * Seeker controls
   */
  onSeekerMouseDown(event: MouseEvent): void {
    this.uiState.isDraggingSeeker = true;
    this.updateSeekerPosition(event);
    
    const handleMouseMove = (e: MouseEvent) => {
      this.updateSeekerPosition(e);
    };
    
    const handleMouseUp = () => {
      this.uiState.isDraggingSeeker = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }

  private updateSeekerPosition(event: MouseEvent): void {
    const seeker = event.currentTarget as HTMLElement;
    const rect = seeker.getBoundingClientRect();
    const percentage = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    this.seekToPercentage(percentage);
  }

  /**
   * Volume slider controls
   */
  onVolumeMouseDown(event: MouseEvent): void {
    this.uiState.isDraggingVolume = true;
    this.updateVolumePosition(event);
    
    const handleMouseMove = (e: MouseEvent) => {
      this.updateVolumePosition(e);
    };
    
    const handleMouseUp = () => {
      this.uiState.isDraggingVolume = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }

  private updateVolumePosition(event: MouseEvent): void {
    const slider = event.currentTarget as HTMLElement;
    const rect = slider.getBoundingClientRect();
    const percentage = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    this.setVolume(percentage / 100);
  }

  /**
   * UI controls
   */
  onMouseMove(): void {
    this.uiState.showControls = true;
    this.uiState.lastMouseMove = Date.now();
    this.resetControlsTimeout();
  }

  onMouseLeave(): void {
    this.uiState.showControls = false;
    this.clearControlsTimeout();
  }

  private resetControlsTimeout(): void {
    this.clearControlsTimeout();
    this.uiState.controlsTimeout = setTimeout(() => {
      if (Date.now() - this.uiState.lastMouseMove > 3000) {
        this.uiState.showControls = false;
      }
    }, 3000);
  }

  private clearControlsTimeout(): void {
    if (this.uiState.controlsTimeout) {
      clearTimeout(this.uiState.controlsTimeout);
      this.uiState.controlsTimeout = null;
    }
  }

  /**
   * Utility functions
   */
  formatTime(seconds: number): string {
    if (!seconds || isNaN(seconds)) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  getProgressPercentage(): number {
    if (!this.videoState.duration) return 0;
    return (this.videoState.currentTime / this.videoState.duration) * 100;
  }

  getBufferedPercentage(): number {
    if (!this.videoState.duration) return 0;
    return (this.videoState.buffered / this.videoState.duration) * 100;
  }

  getVolumePercentage(): number {
    return this.videoState.volume * 100;
  }

  getVolumeIcon(): string {
    if (this.videoState.muted || this.videoState.volume === 0) return '🔇';
    if (this.videoState.volume < 0.3) return '🔈';
    if (this.videoState.volume < 0.7) return '🔉';
    return '🔊';
  }
}
