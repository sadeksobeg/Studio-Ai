import { Component, OnInit, AfterViewInit, Input, Output, EventEmitter, ViewChild, ElementRef, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WaveformService } from '../../services/waveform.service';

/**
 * Professional Waveform Display Component
 * Displays audio waveforms with interactive scrubbing capabilities
 */
@Component({
  selector: 'app-waveform-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './waveform-display.component.html',
  styleUrls: ['./waveform-display.component.css']
})
export class WaveformDisplayComponent implements OnInit, AfterViewInit, OnChanges {
  @ViewChild('waveformCanvas', { static: false }) waveformCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('waveformContainer', { static: false }) waveformContainer!: ElementRef<HTMLDivElement>;

  @Input() audioUrl = '';
  @Input() duration = 0;
  @Input() currentTime = 0;
  @Input() width = 400;
  @Input() height = 60;
  @Input() color = '#4a90e2';
  @Input() backgroundColor = 'transparent';
  @Input() samples = 200;
  @Input() interactive = true;

  @Output() timeChanged = new EventEmitter<number>();
  @Output() waveformReady = new EventEmitter<number[]>();

  // Waveform state
  waveformData: number[] = [];
  isLoading = false;
  hasError = false;
  errorMessage = '';

  // Interaction state
  isDragging = false;
  playheadPosition = 0;

  constructor(private waveformService: WaveformService) {}

  ngOnInit(): void {
    this.updatePlayheadPosition();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['audioUrl'] && this.audioUrl) {
      this.loadWaveform();
    }
    
    if (changes['currentTime']) {
      this.updatePlayheadPosition();
    }
    
    if (changes['width'] || changes['height']) {
      this.redrawWaveform();
    }
  }

  ngAfterViewInit(): void {
    if (this.audioUrl) {
      this.loadWaveform();
    }
    this.setupCanvasSize();
  }

  /**
   * Setup canvas size based on container
   */
  private setupCanvasSize(): void {
    if (this.waveformCanvas && this.waveformContainer) {
      const canvas = this.waveformCanvas.nativeElement;
      const container = this.waveformContainer.nativeElement;
      
      // Set canvas size to match container
      canvas.width = this.width || container.clientWidth;
      canvas.height = this.height || 60;
      
      // Set CSS size for proper scaling
      canvas.style.width = `${canvas.width}px`;
      canvas.style.height = `${canvas.height}px`;
    }
  }

  /**
   * Load waveform data from audio URL
   */
  private async loadWaveform(): Promise<void> {
    if (!this.audioUrl) return;

    this.isLoading = true;
    this.hasError = false;
    this.errorMessage = '';

    try {
      // Check cache first
      const cachedData = this.waveformService.getCachedWaveform(this.audioUrl, this.samples);
      if (cachedData) {
        this.waveformData = cachedData;
        this.isLoading = false;
        this.redrawWaveform();
        this.waveformReady.emit(this.waveformData);
        return;
      }

      // Generate new waveform
      this.waveformData = await this.waveformService.generateWaveform(this.audioUrl, this.samples);
      this.isLoading = false;
      this.redrawWaveform();
      this.waveformReady.emit(this.waveformData);
      
    } catch (error) {
      console.error('Error loading waveform:', error);
      this.isLoading = false;
      this.hasError = true;
      this.errorMessage = 'Failed to load waveform';
      
      // Use fallback waveform
      this.waveformData = Array.from({ length: this.samples }, () => Math.random() * 0.8);
      this.redrawWaveform();
    }
  }

  /**
   * Redraw waveform on canvas
   */
  private redrawWaveform(): void {
    if (!this.waveformCanvas || !this.waveformData.length) return;

    const canvas = this.waveformCanvas.nativeElement;
    this.waveformService.drawWaveformOnCanvas(
      canvas,
      this.waveformData,
      this.color,
      this.backgroundColor
    );

    // Draw playhead
    this.drawPlayhead();
  }

  /**
   * Draw playhead indicator
   */
  private drawPlayhead(): void {
    if (!this.waveformCanvas) return;

    const canvas = this.waveformCanvas.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw playhead line
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.playheadPosition, 0);
    ctx.lineTo(this.playheadPosition, canvas.height);
    ctx.stroke();

    // Draw playhead handle
    ctx.fillStyle = '#ff6b35';
    ctx.beginPath();
    ctx.arc(this.playheadPosition, 10, 6, 0, 2 * Math.PI);
    ctx.fill();
  }

  /**
   * Update playhead position based on current time
   */
  private updatePlayheadPosition(): void {
    if (!this.waveformCanvas) return;

    const canvas = this.waveformCanvas.nativeElement;
    this.playheadPosition = this.waveformService.getWaveformPositionFromTime(
      this.currentTime,
      this.duration,
      canvas.width
    );

    if (!this.isDragging) {
      this.redrawWaveform();
    }
  }

  /**
   * Handle mouse down on waveform
   */
  onWaveformMouseDown(event: MouseEvent): void {
    if (!this.interactive) return;

    this.isDragging = true;
    this.updateTimeFromMousePosition(event);
    
    // Add global mouse event listeners
    document.addEventListener('mousemove', this.onDocumentMouseMove);
    document.addEventListener('mouseup', this.onDocumentMouseUp);
  }

  /**
   * Handle mouse move during drag
   */
  private onDocumentMouseMove = (event: MouseEvent): void => {
    if (!this.isDragging) return;
    this.updateTimeFromMousePosition(event);
  };

  /**
   * Handle mouse up to end drag
   */
  private onDocumentMouseUp = (): void => {
    this.isDragging = false;
    document.removeEventListener('mousemove', this.onDocumentMouseMove);
    document.removeEventListener('mouseup', this.onDocumentMouseUp);
  };

  /**
   * Update time based on mouse position
   */
  private updateTimeFromMousePosition(event: MouseEvent): void {
    if (!this.waveformCanvas) return;

    const canvas = this.waveformCanvas.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    
    const newTime = this.waveformService.getTimeFromWaveformPosition(
      x,
      canvas.width,
      this.duration
    );

    // Clamp time to valid range
    const clampedTime = Math.max(0, Math.min(this.duration, newTime));
    
    // Update playhead position immediately for smooth interaction
    this.playheadPosition = x;
    this.redrawWaveform();
    
    // Emit time change
    this.timeChanged.emit(clampedTime);
  }

  /**
   * Handle canvas click for seeking
   */
  onWaveformClick(event: MouseEvent): void {
    if (!this.interactive) return;
    this.updateTimeFromMousePosition(event);
  }

  /**
   * Get waveform progress percentage
   */
  getProgressPercentage(): number {
    if (this.duration === 0) return 0;
    return (this.currentTime / this.duration) * 100;
  }

  /**
   * Format time for display
   */
  formatTime(seconds: number): string {
    if (!seconds || isNaN(seconds)) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Get waveform statistics
   */
  getWaveformStats(): { min: number; max: number; average: number } {
    if (!this.waveformData.length) {
      return { min: 0, max: 0, average: 0 };
    }

    const min = Math.min(...this.waveformData);
    const max = Math.max(...this.waveformData);
    const average = this.waveformData.reduce((sum, val) => sum + val, 0) / this.waveformData.length;

    return { min, max, average };
  }

  /**
   * Export waveform as image
   */
  exportWaveformImage(): string {
    if (!this.waveformCanvas) return '';
    return this.waveformCanvas.nativeElement.toDataURL('image/png');
  }

  /**
   * Resize waveform
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.setupCanvasSize();
    this.redrawWaveform();
  }

  /**
   * Refresh waveform (reload from source)
   */
  refresh(): void {
    this.waveformService.clearCache();
    this.loadWaveform();
  }
}
