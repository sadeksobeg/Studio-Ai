import { Component, OnInit, Input, Output, EventEmitter, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WaveformDisplayComponent } from '../waveform-display/waveform-display.component';

/**
 * Advanced Timeline Editor Component
 * Provides professional timeline interaction with mouse controls, hover timestamps, and zoom
 */
@Component({
  selector: 'app-timeline-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, WaveformDisplayComponent],
  templateUrl: './timeline-editor.component.html',
  styleUrls: ['./timeline-editor.component.css']
})
export class TimelineEditorComponent implements OnInit {
  @ViewChild('timelineContainer', { static: false }) timelineContainer!: ElementRef<HTMLDivElement>;
  @ViewChild('timelineRuler', { static: false }) timelineRuler!: ElementRef<HTMLDivElement>;
  
  @Input() tracks: any[] = [];
  @Input() currentTime = 0;
  @Input() duration = 0;
  @Input() selectedTool: 'pointer' | 'razor' | 'text' = 'pointer';
  @Input() snappingEnabled = true;
  
  @Output() timeChanged = new EventEmitter<number>();
  @Output() clipSelected = new EventEmitter<any>();
  @Output() clipMoved = new EventEmitter<{clip: any, newStartTime: number}>();
  @Output() clipResized = new EventEmitter<{clip: any, newStartTime: number, newDuration: number}>();
  @Output() clipCut = new EventEmitter<{clip: any, cutPosition: number}>();

  // Timeline properties
  zoomLevel = 100; // Percentage
  pixelsPerSecond = 50;
  minZoom = 25;
  maxZoom = 400;
  
  // Mouse interaction state
  mouseState = {
    isDown: false,
    isDragging: false,
    isResizing: false,
    resizeHandle: null as 'left' | 'right' | null,
    startX: 0,
    startTime: 0,
    targetClip: null as any,
    hoverTime: 0,
    showHoverTime: false
  };

  // Snap settings
  snapThreshold = 10; // pixels
  snapToGrid = true;
  gridInterval = 1; // seconds

  ngOnInit(): void {
    this.updatePixelsPerSecond();
  }

  /**
   * Update pixels per second based on zoom level
   */
  private updatePixelsPerSecond(): void {
    this.pixelsPerSecond = (this.zoomLevel / 100) * 50;
  }

  /**
   * Convert time to pixel position
   */
  timeToPixels(time: number): number {
    return time * this.pixelsPerSecond;
  }

  /**
   * Convert pixel position to time
   */
  pixelsToTime(pixels: number): number {
    return pixels / this.pixelsPerSecond;
  }

  /**
   * Snap time to grid if enabled
   */
  snapTime(time: number): number {
    if (!this.snappingEnabled) return time;
    return Math.round(time / this.gridInterval) * this.gridInterval;
  }

  /**
   * Handle mouse down on timeline
   */
  onTimelineMouseDown(event: MouseEvent): void {
    const rect = this.timelineContainer.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const time = this.pixelsToTime(x);

    this.mouseState.isDown = true;
    this.mouseState.startX = x;
    this.mouseState.startTime = time;

    // Check if clicking on a clip
    const clickedClip = this.getClipAtPosition(x, event.clientY - rect.top);
    
    if (clickedClip) {
      this.handleClipMouseDown(event, clickedClip, x);
    } else {
      // Clicking on empty timeline - seek to position
      this.seekToTime(this.snapTime(time));
    }
  }

  /**
   * Handle mouse down on clip
   */
  private handleClipMouseDown(event: MouseEvent, clip: any, x: number): void {
    const clipRect = this.getClipRect(clip);
    const relativeX = x - clipRect.left;
    
    // Check if clicking on resize handles
    if (relativeX <= 10) {
      // Left resize handle
      this.startResize(clip, 'left');
    } else if (relativeX >= clipRect.width - 10) {
      // Right resize handle
      this.startResize(clip, 'right');
    } else {
      // Middle of clip - start drag
      this.startDrag(clip);
    }
    
    this.clipSelected.emit(clip);
    event.stopPropagation();
  }

  /**
   * Start dragging a clip
   */
  private startDrag(clip: any): void {
    this.mouseState.isDragging = true;
    this.mouseState.targetClip = clip;
  }

  /**
   * Start resizing a clip
   */
  private startResize(clip: any, handle: 'left' | 'right'): void {
    this.mouseState.isResizing = true;
    this.mouseState.resizeHandle = handle;
    this.mouseState.targetClip = clip;
  }

  /**
   * Handle mouse move on timeline
   */
  onTimelineMouseMove(event: MouseEvent): void {
    const rect = this.timelineContainer.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const time = this.pixelsToTime(x);

    // Update hover time
    this.mouseState.hoverTime = time;
    this.mouseState.showHoverTime = true;

    if (!this.mouseState.isDown) {
      this.updateCursor(x, event.clientY - rect.top);
      return;
    }

    const deltaX = x - this.mouseState.startX;
    const deltaTime = this.pixelsToTime(deltaX);

    if (this.mouseState.isDragging && this.mouseState.targetClip) {
      this.handleClipDrag(deltaTime);
    } else if (this.mouseState.isResizing && this.mouseState.targetClip) {
      this.handleClipResize(deltaTime);
    }
  }

  /**
   * Handle clip dragging
   */
  private handleClipDrag(deltaTime: number): void {
    const clip = this.mouseState.targetClip;
    const newStartTime = Math.max(0, clip.startTime + deltaTime);
    const snappedTime = this.snapTime(newStartTime);
    
    // Update clip position visually (temporary)
    clip.tempStartTime = snappedTime;
  }

  /**
   * Handle clip resizing
   */
  private handleClipResize(deltaTime: number): void {
    const clip = this.mouseState.targetClip;
    const handle = this.mouseState.resizeHandle;
    
    if (handle === 'left') {
      const newStartTime = Math.max(0, clip.startTime + deltaTime);
      const newDuration = clip.duration - (newStartTime - clip.startTime);
      
      if (newDuration > 0.1) { // Minimum duration
        clip.tempStartTime = this.snapTime(newStartTime);
        clip.tempDuration = newDuration;
      }
    } else if (handle === 'right') {
      const newDuration = Math.max(0.1, clip.duration + deltaTime);
      clip.tempDuration = newDuration;
    }
  }

  /**
   * Handle mouse up
   */
  onTimelineMouseUp(event: MouseEvent): void {
    if (this.mouseState.isDragging && this.mouseState.targetClip) {
      const clip = this.mouseState.targetClip;
      if (clip.tempStartTime !== undefined) {
        this.clipMoved.emit({ clip, newStartTime: clip.tempStartTime });
        clip.startTime = clip.tempStartTime;
        delete clip.tempStartTime;
      }
    }

    if (this.mouseState.isResizing && this.mouseState.targetClip) {
      const clip = this.mouseState.targetClip;
      const newStartTime = clip.tempStartTime || clip.startTime;
      const newDuration = clip.tempDuration || clip.duration;
      
      this.clipResized.emit({ clip, newStartTime, newDuration });
      clip.startTime = newStartTime;
      clip.duration = newDuration;
      delete clip.tempStartTime;
      delete clip.tempDuration;
    }

    this.resetMouseState();
  }

  /**
   * Handle mouse leave
   */
  onTimelineMouseLeave(): void {
    this.mouseState.showHoverTime = false;
    this.resetMouseState();
  }

  /**
   * Reset mouse interaction state
   */
  private resetMouseState(): void {
    this.mouseState.isDown = false;
    this.mouseState.isDragging = false;
    this.mouseState.isResizing = false;
    this.mouseState.resizeHandle = null;
    this.mouseState.targetClip = null;
  }

  /**
   * Update cursor based on mouse position
   */
  private updateCursor(x: number, y: number): void {
    const clip = this.getClipAtPosition(x, y);
    
    if (!clip) {
      this.timelineContainer.nativeElement.style.cursor = 'default';
      return;
    }

    const clipRect = this.getClipRect(clip);
    const relativeX = x - clipRect.left;
    
    if (relativeX <= 10 || relativeX >= clipRect.width - 10) {
      this.timelineContainer.nativeElement.style.cursor = 'ew-resize';
    } else {
      this.timelineContainer.nativeElement.style.cursor = 'grab';
    }
  }

  /**
   * Get clip at specific position
   */
  private getClipAtPosition(x: number, y: number): any {
    // Find track based on y position
    const trackHeight = 80;
    const trackIndex = Math.floor(y / trackHeight);
    
    if (trackIndex < 0 || trackIndex >= this.tracks.length) return null;
    
    const track = this.tracks[trackIndex];
    const time = this.pixelsToTime(x);
    
    return track.clips.find((clip: any) => 
      time >= clip.startTime && time <= clip.startTime + clip.duration
    );
  }

  /**
   * Get clip rectangle
   */
  private getClipRect(clip: any): { left: number, width: number } {
    const left = this.timeToPixels(clip.tempStartTime || clip.startTime);
    const width = this.timeToPixels(clip.tempDuration || clip.duration);
    return { left, width };
  }

  /**
   * Seek to specific time
   */
  private seekToTime(time: number): void {
    this.timeChanged.emit(Math.max(0, Math.min(this.duration, time)));
  }

  /**
   * Zoom controls
   */
  zoomIn(): void {
    this.setZoom(Math.min(this.maxZoom, this.zoomLevel + 25));
  }

  zoomOut(): void {
    this.setZoom(Math.max(this.minZoom, this.zoomLevel - 25));
  }

  setZoom(level: number): void {
    this.zoomLevel = Math.max(this.minZoom, Math.min(this.maxZoom, level));
    this.updatePixelsPerSecond();
  }

  fitToWindow(): void {
    if (this.duration > 0 && this.timelineContainer) {
      const containerWidth = this.timelineContainer.nativeElement.clientWidth;
      const targetPixelsPerSecond = containerWidth / this.duration;
      const targetZoom = (targetPixelsPerSecond / 50) * 100;
      this.setZoom(Math.max(this.minZoom, Math.min(this.maxZoom, targetZoom)));
    }
  }

  /**
   * Format time for display
   */
  formatTime(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${minutes}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }

  /**
   * Generate time markers for ruler
   */
  get timeMarkers(): number[] {
    const markers: number[] = [];
    const interval = this.getMarkerInterval();
    const maxTime = Math.max(this.duration, 60); // Show at least 60 seconds
    
    for (let time = 0; time <= maxTime; time += interval) {
      markers.push(time);
    }
    
    return markers;
  }

  /**
   * Get appropriate marker interval based on zoom
   */
  private getMarkerInterval(): number {
    if (this.zoomLevel >= 200) return 1;
    if (this.zoomLevel >= 100) return 5;
    if (this.zoomLevel >= 50) return 10;
    return 30;
  }

  /**
   * Get total number of clips across all tracks
   */
  getTotalClips(): number {
    return this.tracks.reduce((total, track) => total + track.clips.length, 0);
  }

  /**
   * Get maximum duration for timeline width
   */
  getTimelineWidth(): number {
    return Math.max(this.duration, 60);
  }

  /**
   * Math reference for template
   */
  Math = Math;
}
