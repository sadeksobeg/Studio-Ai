import { Component, OnInit, OnDestroy, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { MediaService } from '../proxy/medias/media.service';
import { MediaDto } from '../proxy/medias/models';
import { MediaManagerComponent } from './components/media-manager/media-manager.component';
import { VideoPreviewComponent } from './components/video-preview/video-preview.component';
import { AutosaveService } from './services/autosave.service';

@Component({
  selector: 'app-studio',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaManagerComponent, VideoPreviewComponent],
  templateUrl: './studio.component.html',
  styleUrls: ['./studio.component.css']
})
export class StudioComponent implements OnInit, OnDestroy {
  @ViewChild('videoPreview', { static: false }) videoPreview!: ElementRef<HTMLVideoElement>;
  @ViewChild('timeline', { static: false }) timeline!: ElementRef<HTMLDivElement>;

  selectedTool: 'pointer' | 'razor' | 'text' = 'pointer';
  snappingEnabled = true;
  leftTab: 'files' | 'effects' | 'transitions' = 'files';

  mediaFiles: MediaDto[] = [];
  selectedFile: MediaDto | null = null;
  filesView: 'list' | 'thumbnails' = 'list';

  previewMode: 'fit' | 'fill' | 'actual' = 'fit';
  previewWidth = 640;
  previewHeight = 360;

  timelineZoom = 50;
  currentTime = 0;
  duration = 0;
  tracks: any[] = [
    { id: 1, name: 'Track 1', type: 'video', clips: [], muted: false, visible: true, locked: false },
    { id: 2, name: 'Track 2', type: 'video', clips: [], muted: false, visible: true, locked: false },
    { id: 3, name: 'Track 3', type: 'audio', clips: [], muted: false, visible: true, locked: false }
  ];
  selectedClips: any[] = [];

  playback = {
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false
  };

  canUndo = false;
  canRedo = false;
  history: any[] = [];
  historyIndex = -1;
  availableEffects: any[] = [
    { name: 'Blur', category: 'Video', icon: '🌫️' },
    { name: 'Brightness', category: 'Video', icon: '☀️' },
    { name: 'Contrast', category: 'Video', icon: '🔆' },
    { name: 'Fade In', category: 'Audio', icon: '📈' },
    { name: 'Fade Out', category: 'Audio', icon: '📉' }
  ];
  
  availableTransitions: any[] = [
    { name: 'Fade', icon: '🔄' },
    { name: 'Dissolve', icon: '💫' },
    { name: 'Wipe', icon: '🧹' },
    { name: 'Slide', icon: '➡️' }
  ];

  selectedClip: any = null;
  clipProperties = {
    position: { x: 0, y: 0 },
    scale: { x: 100, y: 100 },
    rotation: 0,
    opacity: 100,
    volume: 100
  };

  private subscriptions: Subscription[] = [];

  constructor(
    private http: HttpClient,
    private mediaService: MediaService,
    private autosaveService: AutosaveService
  ) {}

  ngOnInit(): void {
    this.loadMediaFiles();
    this.initializeTimeline();
    this.initializeAutosave();
  }

  private initializeAutosave(): void {
    const currentProject = {
      id: 'current-project',
      name: 'Untitled Project',
      tracks: this.tracks,
      mediaFiles: this.mediaFiles,
      settings: {
        resolution: { width: 1920, height: 1080 },
        frameRate: 30,
        duration: this.duration
      },
      timeline: {
        currentTime: this.currentTime,
        zoom: 100,
        selectedClips: this.selectedClips
      }
    };

    this.autosaveService.setCurrentProject(currentProject);

    this.autosaveService.saveStatus$.subscribe(status => {
      console.log('Auto-save status:', status);
    });

    this.autosaveService.lastSaved$.subscribe(lastSaved => {
      if (lastSaved) {
        console.log('Last saved:', lastSaved.toLocaleTimeString());
      }
    });
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  showMenu(menu: string): void {
    console.log('Show menu:', menu);
  }

  newProject(): void {
    this.tracks.forEach(track => track.clips = []);
    this.selectedClips = [];
    this.selectedClip = null;
    this.currentTime = 0;
    this.duration = 0;
    this.playback.playing = false;
    this.playback.currentTime = 0;
    this.playback.duration = 0;
    if (this.videoPreview) {
      this.videoPreview.nativeElement.src = '';
    }
    console.log('New project created');
  }

  openProject(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (event: any) => {
      const file = event.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const projectData = JSON.parse(e.target?.result as string);
            console.log('Project loaded:', projectData);
          } catch (error) {
            console.error('Error loading project:', error);
          }
        };
        reader.readAsText(file);
      }
    };
    input.click();
  }

  importMedia(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'video/*,audio/*,image/*';
    input.onchange = (event: any) => {
      const files = event.target.files;
      for (let file of files) {
        this.addMediaFile(file);
      }
    };
    input.click();
  }

  exportProject(): void {
    console.log('Export project');
  }

  setTool(tool: 'pointer' | 'razor' | 'text'): void {
    this.selectedTool = tool;
  }

  toggleSnapping(): void {
    this.snappingEnabled = !this.snappingEnabled;
  }

  undo(): void {
    if (this.canUndo) {
      this.historyIndex--;
      this.canUndo = this.historyIndex > 0;
      this.canRedo = true;
    }
  }

  redo(): void {
    if (this.canRedo) {
      this.historyIndex++;
      this.canRedo = this.historyIndex < this.history.length - 1;
      this.canUndo = true;
    }
  }

  setLeftTab(tab: 'files' | 'effects' | 'transitions'): void {
    this.leftTab = tab;
  }

  private loadMediaFiles(): void {
    console.log('🎬 STUDIO: Starting media files loading...');

    this.mediaFiles = [];
    this.addSampleMediaFiles();
    console.log('📺 STUDIO: Sample files loaded as fallback');

    console.log('🔄 STUDIO: Attempting to load backend media files...');

    this.mediaService.getList({
      skipCount: 0,
      maxResultCount: 100,
      sorting: 'creationTime desc'
    }).subscribe({
      next: (response) => {
        try {
          console.log('✅ STUDIO: Backend API response received:', response);

          const backendFiles = response?.items || [];
          if (backendFiles.length > 0) {
            console.log(`📁 STUDIO: Found ${backendFiles.length} backend media files`);

            backendFiles.forEach(file => {
              if (file && file.id) {
                console.log(`📄 STUDIO: Adding backend file: ${file.title || 'Untitled'}`, {
                  id: file.id,
                  hasVideo: !!file.video,
                  videoPath: file.video
                });

                this.mediaFiles.unshift(file);
              }
            });

            console.log(`🎬 STUDIO: Total files after backend merge: ${this.mediaFiles.length}`);
          } else {
            console.log('📝 STUDIO: No backend media files found, using sample files only');
          }
        } catch (processingError) {
          console.error('❌ STUDIO: Error processing backend response:', processingError);
        }
      },
      error: (error) => {
        console.error('❌ STUDIO: Backend API error:', error);
        console.error('❌ STUDIO: Error details:', {
          status: error?.status,
          message: error?.message,
          url: error?.url
        });

        console.log('✅ STUDIO: Continuing with sample files due to backend error');
      }
    });
  }

  private addSampleMediaFiles(): void {
    const sampleFiles = [
      {
        id: 'sample-1',
        title: '📺 Big Buck Bunny.mp4',
        description: 'Big Buck Bunny - Sample video for testing',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        creationTime: new Date().toISOString(),
        projectId: '',
        sourceLanguage: 'en',
        destinationLanguage: 'ar'
      },
      {
        id: 'sample-2',
        title: '📺 Elephant Dream.mp4',
        description: 'Elephant Dream - Another sample video',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
        creationTime: new Date().toISOString(),
        projectId: '',
        sourceLanguage: 'en',
        destinationLanguage: 'ar'
      },
      {
        id: 'sample-3',
        title: '📺 For Bigger Blazes.mp4',
        description: 'For Bigger Blazes - Third sample video',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        creationTime: new Date().toISOString(),
        projectId: '',
        sourceLanguage: 'en',
        destinationLanguage: 'ar'
      }
    ];

    this.mediaFiles.push(...sampleFiles);

    sampleFiles.forEach((file, index) => {
      (file as any).duration = 30 + (index * 15);
      (file as any).videoWidth = 1920;
      (file as any).videoHeight = 1080;
      (file as any).aspectRatio = 16/9;
      console.log(`📺 STUDIO: Set placeholder metadata for ${file.title}:`, {
        duration: (file as any).duration,
        resolution: `${(file as any).videoWidth}x${(file as any).videoHeight}`
      });
    });

    console.log(`📺 STUDIO: Added ${sampleFiles.length} sample media files. Total: ${this.mediaFiles.length}`);
  }

  private loadVideoMetadata(file: MediaDto): void {
    if (!file) {
      console.warn('loadVideoMetadata called with null/undefined file');
      return;
    }

    if (file.id && file.id.startsWith('sample-')) {
      console.log(`Skipping metadata loading for sample video: ${file.title || 'unknown file'}`);
      return;
    }

    if (!file.video || file.video.trim() === '') {
      console.log(`No video URL for ${file.title || 'unknown file'}, trying backend download`);
      this.tryBackendVideoDownload(file);
      return;
    }

    console.log(`Loading metadata for ${file.title || 'unknown file'} from URL: ${file.video}`);
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.src = file.video;

    const timeout = setTimeout(() => {
      console.warn(`Metadata loading timeout for ${file.title || 'unknown file'}`);
      this.tryBackendVideoDownload(file);
    }, 10000);

    video.addEventListener('loadedmetadata', () => {
      clearTimeout(timeout);
      (file as any).duration = video.duration;
      (file as any).videoWidth = video.videoWidth;
      (file as any).videoHeight = video.videoHeight;
      (file as any).aspectRatio = video.videoWidth / video.videoHeight;

      console.log(`Loaded metadata for ${file.title || 'unknown file'}:`, {
        duration: video.duration,
        resolution: `${video.videoWidth}x${video.videoHeight}`
      });
    });

    video.addEventListener('error', (e) => {
      clearTimeout(timeout);
      console.warn(`Error loading metadata for ${file.title || 'unknown file'}:`, e);
      this.tryBackendVideoDownload(file);
    });

    video.load();
  }

  private tryBackendVideoDownload(file: MediaDto): void {
    if (!file || !file.id) {
      console.log(`No file or ID for ${file?.title || 'unknown file'}, setting default metadata`);
      this.setDefaultMetadata(file);
      return;
    }

    console.log(`Attempting backend video download for: ${file.title || 'unknown file'}`);

    this.mediaService.downloadVideo(file.id).subscribe({
      next: (videoBlob: Blob) => {
        if (videoBlob && videoBlob.size > 0) {
          console.log(`Backend video downloaded successfully: ${file.title || 'unknown file'}, size: ${videoBlob.size} bytes`);

          const videoUrl = URL.createObjectURL(videoBlob);
          (file as any).video = videoUrl;
          (file as any).videoSource = 'backend';

          this.loadVideoMetadataFromBlob(file, videoUrl);
        } else {
          console.warn(`Downloaded blob is empty for: ${file.title || 'unknown file'}`);
          this.setDefaultMetadata(file);
        }
      },
      error: (error) => {
        console.error(`Backend video download failed for: ${file.title || 'unknown file'}`, error);
        this.setDefaultMetadata(file);
      }
    });
  }

  private loadVideoMetadataFromBlob(file: MediaDto, videoUrl: string): void {
    const video = document.createElement('video');
    video.src = videoUrl;

    video.addEventListener('loadedmetadata', () => {
      (file as any).duration = video.duration;
      (file as any).videoWidth = video.videoWidth;
      (file as any).videoHeight = video.videoHeight;
      (file as any).aspectRatio = video.videoWidth / video.videoHeight;

      console.log(`Loaded blob metadata for ${file.title}:`, {
        duration: video.duration,
        resolution: `${video.videoWidth}x${video.videoHeight}`
      });
    });

    video.addEventListener('error', (e) => {
      console.error(`Error loading blob metadata for ${file.title}:`, e);
      this.setDefaultMetadata(file);
    });

    video.load();
  }

  /**
   * Try to get backend video for preview (ENHANCED WITH PROPER ERROR HANDLING)
   */
  private tryBackendVideoForPreview(file: MediaDto): void {
    if (!this.videoPreview || !file.id) {
      this.showVideoPlaceholderInPreview(file);
      return;
    }

    console.log(`Attempting to download backend video for preview: ${file.title || 'unknown file'}`);

    const video = this.videoPreview.nativeElement;

    video.poster = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE4MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iIzY2NiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPkxvYWRpbmcgVmlkZW8uLi48L3RleHQ+PC9zdmc+';

    this.mediaService.downloadVideo(file.id).subscribe({
      next: (videoBlob: Blob) => {
        if (videoBlob && videoBlob.size > 0) {
          console.log(`✅ Backend video downloaded successfully for preview: ${file.title || 'unknown file'}`);
          const videoUrl = URL.createObjectURL(videoBlob);

          // Update the file object with the blob URL
          (file as any).video = videoUrl;
          (file as any).blobUrl = videoUrl; // Keep track of blob URL for cleanup

          // Set video source and load
          video.src = videoUrl;
          video.poster = ''; // Clear loading poster
          this.loadVideoMetadataForPreview(file, video);
        } else {
          console.warn(`❌ Downloaded blob is empty for preview: ${file.title || 'unknown file'}`);
          this.showVideoPlaceholderInPreview(file);
        }
      },
      error: (error) => {
        console.error(`❌ Backend video download failed for preview: ${file.title || 'unknown file'}`, error);

        // Enhanced blob storage error detection
        const isBlobStorageError = this.isBlobStorageError(error);

        if (isBlobStorageError) {
          console.warn('🚫 BLOB storage error in preview - video file not found in storage for:', file.title || 'unknown file');
          this.setDefaultMetadata(file);
        }

        // Show placeholder with error information
        this.showVideoPlaceholderInPreview(file);
      }
    });
  }

  /**
   * Get sample video URL based on file title
   */
  private getSampleVideoUrl(title: string): string | null {
    // Map common sample video names to their URLs
    const sampleVideoMap: { [key: string]: string } = {
      'sample1.mp4': '/assets/videos/sample1.mp4',
      'sample2.mp4': '/assets/videos/sample2.mp4',
      'sample3.mp4': '/assets/videos/sample3.mp4',
      'test.mp4': '/assets/videos/test.mp4',
      'demo.mp4': '/assets/videos/demo.mp4'
    };

    // Try exact match first
    if (sampleVideoMap[title]) {
      return sampleVideoMap[title];
    }

    // Try partial matches
    for (const [key, url] of Object.entries(sampleVideoMap)) {
      if (title.toLowerCase().includes(key.toLowerCase().replace('.mp4', ''))) {
        return url;
      }
    }

    return null;
  }

  /**
   * Show video placeholder in preview when video cannot be loaded
   */
  private showVideoPlaceholderInPreview(file: MediaDto): void {
    if (!this.videoPreview) return;

    const video = this.videoPreview.nativeElement;
    console.log(`Showing placeholder in preview for ${file.title}`);

    // Clear the video source and show placeholder
    video.src = '';
    video.poster = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzIwIiBoZWlnaHQ9IjE4MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PHRleHQgeD0iNTAlIiB5PSI1MCUiIGZvbnQtZmFtaWx5PSJBcmlhbCIgZm9udC1zaXplPSIxOCIgZmlsbD0iIzY2NiIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZHk9Ii4zZW0iPk5vIFByZXZpZXcgQXZhaWxhYmxlPC90ZXh0Pjwvc3ZnPg==';

    // Use metadata from file if available
    if ((file as any).duration) {
      this.duration = (file as any).duration;
      this.playback.duration = (file as any).duration;
    }
  }

  /**
   * Load video metadata for preview
   */
  private loadVideoMetadataForPreview(file: MediaDto, video: HTMLVideoElement): void {
    // Load video metadata
    video.addEventListener('loadedmetadata', () => {
      this.duration = video.duration;
      this.playback.duration = video.duration;
      console.log('Video loaded to preview:', {
        title: file.title,
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight
      });
    });

    video.addEventListener('timeupdate', () => {
      this.currentTime = video.currentTime;
      this.playback.currentTime = video.currentTime;
    });

    video.addEventListener('ended', () => {
      this.playback.playing = false;
    });

    video.addEventListener('error', (e) => {
      console.warn(`Video preview loading error for ${file.title}:`, e);
      // Use file metadata as fallback
      if ((file as any).duration) {
        this.duration = (file as any).duration;
        this.playback.duration = (file as any).duration;
      }
    });

    video.load();
  }

  private setDefaultMetadata(file: MediaDto): void {
    // Set reasonable default metadata
    (file as any).duration = 60; // 1 minute default
    (file as any).videoWidth = 1920;
    (file as any).videoHeight = 1080;
    (file as any).aspectRatio = 16/9;

    console.log(`Set default metadata for ${file.title}`);
  }

  /**
   * Set metadata for missing videos with specific error information
   */
  private setMissingVideoMetadata(file: MediaDto, reason: string): void {
    console.log(`Setting missing video metadata for ${file.title}, reason: ${reason}`);
    // Set metadata indicating the video is missing
    (file as any).duration = 0; // Unknown duration
    (file as any).videoWidth = 1920;
    (file as any).videoHeight = 1080;
    (file as any).aspectRatio = 16/9;
    (file as any).videoSource = 'missing';
    (file as any).errorReason = reason;
  }

  private addMediaFile(file: File): void {
    // For now, just create a temporary media object for local files
    // In a real implementation, you would upload this to the backend first
    const mediaFile: MediaDto = {
      id: Date.now().toString(),
      title: file.name,
      description: `Local file: ${file.name}`,
      video: URL.createObjectURL(file),
      projectId: '',
      sourceLanguage: 'en',
      destinationLanguage: 'ar'
    };
    this.mediaFiles.push(mediaFile);
  }

  // This method is now replaced by the enhanced version below

  loadVideoToPreview(file: MediaDto): void {
    console.log('🎬 LOAD VIDEO TO PREVIEW START:', file.title);

    if (!this.videoPreview) {
      console.log('❌ Video preview element not available');
      return;
    }

    console.log(`🎬 Loading video to preview: ${file.title}`);
    const video = this.videoPreview.nativeElement;

    // Try different video sources in order of preference
    let videoSrc = '';

    // 1. Check if file already has a video URL (from sample videos or proper URLs)
    if (file.video && file.video.trim() !== '') {
      const videoValue = file.video;

      // Check if it's a proper URL or just a blob filename
      if (videoValue.startsWith('http://') || videoValue.startsWith('https://') || videoValue.startsWith('blob:')) {
        videoSrc = videoValue;
        console.log(`✅ Using existing video URL for preview: ${videoSrc}`);
      } else {
        console.log(`📁 Video property contains blob filename, will try backend download: ${videoValue}`);
        // Don't set videoSrc, let it fall through to backend download
      }
    }
    // 2. Try to construct sample video URL if it looks like a sample
    else if (file.title && (file.title.includes('sample') || file.title.includes('test'))) {
      const sampleVideoUrl = this.getSampleVideoUrl(file.title);
      if (sampleVideoUrl) {
        videoSrc = sampleVideoUrl;
        file.video = videoSrc; // Cache it for future use
        console.log(`✅ Using sample video URL for preview: ${videoSrc}`);
      }
    }

    // 3. If we have a video source, load it
    if (videoSrc) {
      console.log(`🎬 SETTING VIDEO SRC: ${videoSrc}`);
      video.src = videoSrc;
      this.loadVideoMetadataForPreview(file, video);
    } else {
      // 4. Try backend download for blob storage videos
      console.log(`🔄 No direct video source available for ${file.title}, trying backend download`);
      this.tryBackendVideoForPreview(file);
    }
  }

  // Timeline Management
  private initializeTimeline(): void {
    // Initialize timeline with default settings
    this.duration = 300; // 5 minutes default
  }

  addToTimeline(file: MediaDto, startTime: number = 0): void {
    // Add file to the first available track
    const track = this.tracks.find(t => t.type === 'video');
    if (track) {
      // Use pre-loaded metadata if available, otherwise load it
      const duration = (file as any).duration || 10;

      // If startTime is 0, place clip at the end of existing clips for sequential playback
      if (startTime === 0 && track.clips.length > 0) {
        const lastClip = track.clips[track.clips.length - 1];
        startTime = lastClip.startTime + lastClip.duration;
      }

      const clip = {
        id: Date.now() + Math.random(), // Ensure unique IDs for rapid additions
        name: file.title || 'Untitled',
        file: file,
        startTime: startTime,
        duration: duration,
        track: track.id,
        videoSrc: file.video,
        selected: false,
        metadata: {
          width: (file as any).videoWidth || 1920,
          height: (file as any).videoHeight || 1080,
          aspectRatio: (file as any).aspectRatio || 16/9
        },
        // Add properties for sequential playback
        sequenceIndex: track.clips.length,
        isSequential: startTime === 0 && track.clips.length > 0
      };

      track.clips.push(clip);
      console.log('Added clip to timeline:', clip);
      console.log('Timeline now has', track.clips.length, 'clips');

      // Update timeline duration if this clip extends it
      const clipEnd = startTime + duration;
      if (clipEnd > this.duration) {
        this.duration = clipEnd;
        this.playback.duration = clipEnd;
      }

      // Auto-select the new clip and update preview
      this.selectClip(clip);
      this.notifyProjectChange();

      // Load this clip to preview if it's the first one
      if (track.clips.length === 1) {
        this.loadVideoToPreview(file);
      }

      // If metadata wasn't pre-loaded, load it now
      if (!(file as any).duration) {
        this.loadVideoMetadata(file);
      }
    }
  }

  // Handle drag and drop from media to timeline
  onTimelineDrop(event: DragEvent): void {
    event.preventDefault();
    const data = event.dataTransfer?.getData('text/plain');
    if (data) {
      try {
        const fileData = JSON.parse(data);
        const file = this.mediaFiles.find(f => f.id === fileData.id);
        if (file) {
          // Calculate drop position on timeline
          const rect = (event.target as HTMLElement).getBoundingClientRect();
          const x = event.clientX - rect.left;
          let startTime = x / this.timelineZoom;

          // Snap to grid if snapping is enabled
          if (this.snappingEnabled) {
            const snapInterval = 1; // 1 second intervals
            startTime = Math.round(startTime / snapInterval) * snapInterval;
          }

          this.addToTimeline(file, Math.max(0, startTime));
        }
      } catch (e) {
        console.error('Error parsing drop data:', e);
      }
    }

    // Remove drag over styling
    this.removeDragOverStyling();
  }

  onTimelineDragOver(event: DragEvent): void {
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';

    // Add visual feedback
    this.addDragOverStyling(event);
  }

  onTimelineDragLeave(_event: DragEvent): void {
    this.removeDragOverStyling();
  }

  private addDragOverStyling(event: DragEvent): void {
    const target = event.target as HTMLElement;
    const track = target.closest('.timeline-track');
    if (track) {
      track.classList.add('drag-over');
    }
  }

  private removeDragOverStyling(): void {
    const tracks = document.querySelectorAll('.timeline-track.drag-over');
    tracks.forEach(track => track.classList.remove('drag-over'));
  }

  onMediaDragStart(event: DragEvent, file: MediaDto): void {
    event.dataTransfer?.setData('text/plain', JSON.stringify({ id: file.id, type: 'media' }));
  }

  // Playback Controls
  togglePlayback(): void {
    this.playback.playing = !this.playback.playing;
    if (this.videoPreview) {
      if (this.playback.playing) {
        this.videoPreview.nativeElement.play();
        this.startTimelinePlayback();
      } else {
        this.videoPreview.nativeElement.pause();
        this.stopTimelinePlayback();
      }
    }
  }

  private timelinePlaybackInterval: any = null;

  private startTimelinePlayback(): void {
    this.stopTimelinePlayback();
    this.timelinePlaybackInterval = setInterval(() => {
      if (this.playback.playing && this.videoPreview) {
        this.currentTime = this.videoPreview.nativeElement.currentTime;
        this.playback.currentTime = this.currentTime;

        // Check if we've reached the end
        if (this.currentTime >= this.duration) {
          this.playback.playing = false;
          this.stopTimelinePlayback();
        }
      }
    }, 100); // Update every 100ms
  }

  private stopTimelinePlayback(): void {
    if (this.timelinePlaybackInterval) {
      clearInterval(this.timelinePlaybackInterval);
      this.timelinePlaybackInterval = null;
    }
  }

  goToStart(): void {
    this.seekToTime(0);
  }

  goToEnd(): void {
    this.seekToTime(this.duration);
  }

  stepBackward(): void {
    const stepSize = 1 / 30; // 1 frame at 30fps
    this.seekToTime(this.currentTime - stepSize);
  }

  stepForward(): void {
    const stepSize = 1 / 30; // 1 frame at 30fps
    this.seekToTime(this.currentTime + stepSize);
  }

  toggleMute(): void {
    this.playback.muted = !this.playback.muted;
    if (this.videoPreview) {
      this.videoPreview.nativeElement.muted = this.playback.muted;
    }
  }

  // Track Management
  toggleTrackMute(track: any): void {
    track.muted = !track.muted;
  }

  toggleTrackVisibility(track: any): void {
    track.visible = !track.visible;
  }

  toggleTrackLock(track: any): void {
    track.locked = !track.locked;
  }

  // Clip Management
  selectClip(clip: any, multiSelect: boolean = false): void {
    if (multiSelect) {
      // Multi-selection with Ctrl/Cmd
      const index = this.selectedClips.indexOf(clip);
      if (index >= 0) {
        this.selectedClips.splice(index, 1);
        this.selectedClip = this.selectedClips.length > 0 ? this.selectedClips[0] : null;
      } else {
        this.selectedClips.push(clip);
        this.selectedClip = clip;
      }
    } else {
      // Single selection
      this.selectedClip = clip;
      this.selectedClips = [clip];
    }

    // Load clip to preview
    if (clip && clip.file) {
      this.loadVideoToPreview(clip.file);
      // Set video time to clip start
      if (this.videoPreview) {
        this.videoPreview.nativeElement.currentTime = clip.startTime;
      }
    }
  }

  isClipSelected(clip: any): boolean {
    return this.selectedClips.includes(clip);
  }

  deleteSelectedClips(): void {
    this.selectedClips.forEach(clip => {
      const track = this.tracks.find(t => t.clips.includes(clip));
      if (track) {
        const index = track.clips.indexOf(clip);
        track.clips.splice(index, 1);
      }
    });
    this.selectedClips = [];
    this.selectedClip = null;
  }

  // Razor tool functionality
  onTimelineClick(event: MouseEvent, track: any): void {
    if (this.selectedTool === 'razor') {
      this.cutClipAtPosition(event, track);
    } else {
      // Normal selection behavior
      const rect = (event.target as HTMLElement).getBoundingClientRect();
      const x = event.clientX - rect.left;
      const timePosition = x / this.timelineZoom;

      // Find clip at this position
      const clip = track.clips.find((c: any) =>
        timePosition >= c.startTime && timePosition <= c.startTime + c.duration
      );

      if (clip) {
        this.selectClip(clip);
      } else {
        this.selectedClips = [];
        this.selectedClip = null;
      }
    }
  }

  onTimelineMouseMove(event: MouseEvent): void {
    if (this.selectedTool === 'razor') {
      this.showCutPreview(event);
    }
  }

  /**
   * Show visual preview of where the cut will be made
   */
  showCutPreview(event: MouseEvent): void {
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    const x = event.clientX - rect.left;
    let cutPosition = x / this.timelineZoom;

    // Snap to grid if snapping is enabled
    if (this.snappingEnabled) {
      const snapInterval = 0.1; // More precise snapping for cutting
      cutPosition = Math.round(cutPosition / snapInterval) * snapInterval;
    }

    // Store cut preview position for visual feedback
    (this as any).cutPreview = {
      position: cutPosition,
      x: cutPosition * this.timelineZoom,
      visible: true,
      canCut: this.canCutAtPosition(cutPosition)
    };
  }

  /**
   * Check if cutting is possible at the given position
   */
  private canCutAtPosition(position: number): boolean {
    const videoTrack = this.tracks.find(t => t.type === 'video');
    if (!videoTrack) return false;

    const clipAtPosition = videoTrack.clips.find((c: any) =>
      position > c.startTime + 0.1 && position < c.startTime + c.duration - 0.1
    );

    return !!clipAtPosition;
  }

  /**
   * Hide cut preview when mouse leaves timeline
   */
  hideCutPreview(): void {
    (this as any).cutPreview = { visible: false };
  }

  onTimelineMouseLeave(): void {
    this.hideCutPreview();
  }



  cutClipAtPosition(event: MouseEvent, track: any): void {
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    const x = event.clientX - rect.left;
    let cutPosition = x / this.timelineZoom;

    // Enhanced snapping with more precision
    if (this.snappingEnabled) {
      const snapInterval = 0.1; // More precise 0.1 second intervals for cutting
      cutPosition = Math.round(cutPosition / snapInterval) * snapInterval;
    }

    // Find clip to cut
    const clipToCut = track.clips.find((c: any) =>
      cutPosition > c.startTime && cutPosition < c.startTime + c.duration
    );

    if (clipToCut) {
      const cutPoint = cutPosition - clipToCut.startTime;

      // Enhanced edge detection (minimum 0.05 seconds for more precision)
      if (cutPoint < 0.05 || (clipToCut.duration - cutPoint) < 0.05) {
        console.log('🔪 STUDIO: Cut position too close to clip edge');
        this.showCutFeedback('Cut position too close to edge', 'warning');
        return;
      }

      // Store original clip data for undo functionality
      const originalClip = { ...clipToCut };

      // Create second part of the clip with enhanced metadata
      const secondClip = {
        ...clipToCut,
        id: Date.now() + Math.random(),
        name: this.generateClipName(clipToCut.name, 2),
        startTime: cutPosition,
        duration: clipToCut.duration - cutPoint,
        // Add cut metadata
        cutInfo: {
          originalClipId: clipToCut.id,
          cutPosition: cutPoint,
          isSecondPart: true
        }
      };

      // Update first part with enhanced metadata
      clipToCut.duration = cutPoint;
      clipToCut.name = this.generateClipName(originalClip.name, 1);
      clipToCut.cutInfo = {
        originalClipId: clipToCut.id,
        cutPosition: cutPoint,
        isFirstPart: true
      };

      // Add second part to track
      const clipIndex = track.clips.indexOf(clipToCut);
      track.clips.splice(clipIndex + 1, 0, secondClip);

      // Select the first part
      this.selectClip(clipToCut);

      // Show success feedback
      this.showCutFeedback(`Cut "${originalClip.name}" at ${this.formatTime(cutPoint)}`, 'success');

      console.log('🔪 STUDIO: Cut clip successfully:', {
        original: originalClip.name,
        cutPosition: cutPosition,
        firstPart: { name: clipToCut.name, duration: clipToCut.duration },
        secondPart: { name: secondClip.name, duration: secondClip.duration }
      });

      // Hide cut preview
      this.hideCutPreview();

      // Notify project change for auto-save
      this.notifyProjectChange();
    } else {
      this.showCutFeedback('No clip found at cut position', 'warning');
    }
  }

  /**
   * Generate appropriate clip names after cutting
   */
  private generateClipName(originalName: string, partNumber: number): string {
    // Remove existing part numbers
    const cleanName = originalName.replace(/ \(\d+\)$/, '');
    return `${cleanName} (${partNumber})`;
  }

  /**
   * Show visual feedback for cutting operations
   */
  private showCutFeedback(message: string, type: 'success' | 'warning' | 'error'): void {
    // Create feedback element
    const feedback = document.createElement('div');
    feedback.className = `cut-feedback cut-feedback-${type}`;
    feedback.textContent = message;
    feedback.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 16px;
      border-radius: 6px;
      color: white;
      font-weight: 600;
      z-index: 1000;
      animation: slideInRight 0.3s ease-out;
      background: ${type === 'success' ? '#28a745' : type === 'warning' ? '#ffc107' : '#dc3545'};
    `;

    document.body.appendChild(feedback);

    // Remove after 3 seconds
    setTimeout(() => {
      feedback.style.animation = 'slideOutRight 0.3s ease-in';
      setTimeout(() => feedback.remove(), 300);
    }, 3000);
  }

  // Clip Dragging and Resizing
  private dragState: {
    isDragging: boolean;
    isResizing: boolean;
    resizeHandle: 'left' | 'right' | null;
    startX: number;
    startTime: number;
    startDuration: number;
    clip: any;
  } = {
    isDragging: false,
    isResizing: false,
    resizeHandle: null,
    startX: 0,
    startTime: 0,
    startDuration: 0,
    clip: null
  };

  onClipMouseDown(event: MouseEvent, clip: any): void {
    event.preventDefault();
    event.stopPropagation();

    const rect = (event.target as HTMLElement).getBoundingClientRect();
    const x = event.clientX - rect.left;
    const clipWidth = rect.width;

    // Check if clicking on resize handles (first/last 10px)
    if (x <= 10) {
      this.startClipResize(event, clip, 'left');
    } else if (x >= clipWidth - 10) {
      this.startClipResize(event, clip, 'right');
    } else {
      this.startClipDrag(event, clip);
    }
  }

  private startClipDrag(event: MouseEvent, clip: any): void {
    this.dragState = {
      isDragging: true,
      isResizing: false,
      resizeHandle: null,
      startX: event.clientX,
      startTime: clip.startTime,
      startDuration: clip.duration,
      clip: clip
    };

    this.selectClip(clip, event.ctrlKey || event.metaKey);
    this.addDragListeners();
  }

  private startClipResize(event: MouseEvent, clip: any, handle: 'left' | 'right'): void {
    this.dragState = {
      isDragging: false,
      isResizing: true,
      resizeHandle: handle,
      startX: event.clientX,
      startTime: clip.startTime,
      startDuration: clip.duration,
      clip: clip
    };

    this.selectClip(clip);
    this.addDragListeners();
  }

  private addDragListeners(): void {
    document.addEventListener('mousemove', this.onDocumentMouseMove);
    document.addEventListener('mouseup', this.onDocumentMouseUp);
    document.body.style.cursor = this.dragState.isResizing ? 'ew-resize' : 'grabbing';
  }

  private onDocumentMouseMove = (event: MouseEvent): void => {
    if (!this.dragState.isDragging && !this.dragState.isResizing) return;

    const deltaX = event.clientX - this.dragState.startX;
    const deltaTime = deltaX / this.timelineZoom;

    if (this.dragState.isDragging) {
      // Move clip
      let newStartTime = this.dragState.startTime + deltaTime;

      // Snap to grid if enabled
      if (this.snappingEnabled) {
        newStartTime = Math.round(newStartTime);
      }

      // Prevent negative time
      newStartTime = Math.max(0, newStartTime);

      this.dragState.clip.startTime = newStartTime;

    } else if (this.dragState.isResizing) {
      // Resize clip
      if (this.dragState.resizeHandle === 'left') {
        let newStartTime = this.dragState.startTime + deltaTime;
        newStartTime = Math.max(0, newStartTime);

        const newDuration = this.dragState.startDuration - (newStartTime - this.dragState.startTime);
        if (newDuration > 0.1) { // Minimum duration
          this.dragState.clip.startTime = newStartTime;
          this.dragState.clip.duration = newDuration;
        }
      } else if (this.dragState.resizeHandle === 'right') {
        const newDuration = this.dragState.startDuration + deltaTime;
        if (newDuration > 0.1) { // Minimum duration
          this.dragState.clip.duration = newDuration;
        }
      }
    }
  };

  private onDocumentMouseUp = (): void => {
    document.removeEventListener('mousemove', this.onDocumentMouseMove);
    document.removeEventListener('mouseup', this.onDocumentMouseUp);
    document.body.style.cursor = '';

    // Update timeline duration if needed
    this.updateTimelineDuration();

    this.dragState = {
      isDragging: false,
      isResizing: false,
      resizeHandle: null,
      startX: 0,
      startTime: 0,
      startDuration: 0,
      clip: null
    };
  };

  private updateTimelineDuration(): void {
    let maxTime = 0;
    this.tracks.forEach(track => {
      track.clips.forEach((clip: any) => {
        const clipEnd = clip.startTime + clip.duration;
        if (clipEnd > maxTime) {
          maxTime = clipEnd;
        }
      });
    });

    if (maxTime > this.duration) {
      this.duration = maxTime;
      this.playback.duration = maxTime;
    }
  }

  // Timeline Playhead Controls
  onTimelineBackgroundClick(event: MouseEvent): void {
    if (this.selectedTool !== 'razor') {
      const rect = (event.target as HTMLElement).getBoundingClientRect();
      const x = event.clientX - rect.left;
      const newTime = x / this.timelineZoom;
      this.seekToTime(newTime);
    }
  }

  startPlayheadDrag(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startTime = this.currentTime;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaX = e.clientX - startX;
      const deltaTime = deltaX / this.timelineZoom;
      const newTime = Math.max(0, Math.min(this.duration, startTime + deltaTime));
      this.seekToTime(newTime);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }

  private seekToTime(time: number): void {
    this.currentTime = Math.max(0, Math.min(this.duration, time));
    this.playback.currentTime = this.currentTime;

    if (this.videoPreview) {
      this.videoPreview.nativeElement.currentTime = this.currentTime;
    }

    // Update preview based on timeline clips
    this.updatePreviewFromTimeline();
  }

  private updatePreviewFromTimeline(): void {
    // Find the clip that should be playing at current time
    let activeClip = null;

    for (const track of this.tracks) {
      for (const clip of track.clips) {
        if (this.currentTime >= clip.startTime &&
            this.currentTime < clip.startTime + clip.duration) {
          activeClip = clip;
          break;
        }
      }
      if (activeClip) break;
    }

    if (activeClip && activeClip.file && this.videoPreview) {
      // Load the clip's video if it's different from current
      if (this.videoPreview.nativeElement.src !== activeClip.file.video) {
        this.loadVideoToPreview(activeClip.file);
      }

      // Set video time relative to clip
      const clipTime = this.currentTime - activeClip.startTime;
      this.videoPreview.nativeElement.currentTime = clipTime;
    }
  }

  // Zoom Controls
  zoomIn(): void {
    this.timelineZoom = Math.min(200, this.timelineZoom + 10);
  }

  zoomOut(): void {
    this.timelineZoom = Math.max(10, this.timelineZoom - 10);
  }

  fitTimelineToWindow(): void {
    if (this.duration > 0) {
      const timelineElement = document.querySelector('.timeline-tracks');
      if (timelineElement) {
        const containerWidth = timelineElement.clientWidth;
        this.timelineZoom = Math.max(10, Math.min(200, containerWidth / this.duration));
      }
    }
  }

  // Track Management
  addVideoTrack(): void {
    const newTrack = {
      id: Date.now(),
      name: `Video Track ${this.tracks.filter(t => t.type === 'video').length + 1}`,
      type: 'video',
      clips: [],
      muted: false,
      visible: true,
      locked: false
    };
    this.tracks.push(newTrack);
    console.log('Added video track:', newTrack);
  }

  addAudioTrack(): void {
    const newTrack = {
      id: Date.now(),
      name: `Audio Track ${this.tracks.filter(t => t.type === 'audio').length + 1}`,
      type: 'audio',
      clips: [],
      muted: false,
      visible: true,
      locked: false
    };
    this.tracks.push(newTrack);
    console.log('Added audio track:', newTrack);
  }

  // Clipboard functionality
  clipboardClips: any[] = [];

  copySelectedClips(): void {
    this.clipboardClips = this.selectedClips.map(clip => ({
      ...clip,
      id: null // Will be assigned new ID when pasted
    }));
    console.log('Copied clips:', this.clipboardClips.length);
  }

  pasteClips(): void {
    if (this.clipboardClips.length === 0) return;

    const pasteTime = this.currentTime;
    const firstTrack = this.tracks.find(t => t.type === 'video');

    if (firstTrack) {
      this.clipboardClips.forEach((clipData, index) => {
        const newClip = {
          ...clipData,
          id: Date.now() + index,
          startTime: pasteTime + (index * 0.1) // Slight offset for multiple clips
        };
        firstTrack.clips.push(newClip);
      });
      console.log('Pasted clips:', this.clipboardClips.length);
    }
  }

  // Utility Functions
  formatDuration(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${minutes}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }

  // Keyboard Shortcuts
  @HostListener('window:keydown', ['$event'])
  handleKeyboardShortcut(event: KeyboardEvent): void {
    // Prevent shortcuts when typing in input fields
    if ((event.target as HTMLElement).tagName === 'INPUT' ||
        (event.target as HTMLElement).tagName === 'TEXTAREA') {
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      switch (event.key) {
        case 'z':
          event.preventDefault();
          this.undo();
          break;
        case 'y':
          event.preventDefault();
          this.redo();
          break;
        case 's':
          event.preventDefault();
          this.saveProject();
          break;
        case 'c':
          event.preventDefault();
          this.copySelectedClips();
          break;
        case 'v':
          event.preventDefault();
          this.pasteClips();
          break;
        case 'a':
          event.preventDefault();
          this.selectAllClips();
          break;
      }
    } else {
      switch (event.key) {
        case ' ':
          event.preventDefault();
          this.togglePlayback();
          break;
        case 'v':
          this.setTool('pointer');
          break;
        case 'c':
          this.setTool('razor');
          break;
        case 't':
          this.setTool('text');
          break;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          this.deleteSelectedClips();
          break;
        case 'Home':
          event.preventDefault();
          this.goToStart();
          break;
        case 'End':
          event.preventDefault();
          this.goToEnd();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          this.stepBackward();
          break;
        case 'ArrowRight':
          event.preventDefault();
          this.stepForward();
          break;
      }
    }
  }

  selectAllClips(): void {
    this.selectedClips = [];
    this.tracks.forEach(track => {
      this.selectedClips.push(...track.clips);
    });
    this.selectedClip = this.selectedClips.length > 0 ? this.selectedClips[0] : null;
    console.log('Selected all clips:', this.selectedClips.length);
  }

  // Video Preview Event Handlers
  onPreviewTimeChanged(time: number): void {
    this.currentTime = time;
    this.playback.currentTime = time;

    // Check if we need to switch to the next clip during playback
    if (this.playback.playing) {
      this.checkForClipTransition(time);
    }
  }

  onPreviewPlayStateChanged(isPlaying: boolean): void {
    this.playback.playing = isPlaying;
  }

  onPreviewDurationChanged(_duration: number): void {
    // Don't override timeline duration with individual clip duration
    // Individual clip durations are handled separately
    this.notifyProjectChange();
  }

  /**
   * Check if we need to transition to the next clip during playback
   */
  private checkForClipTransition(currentTime: number): void {
    const videoTrack = this.tracks.find(t => t.type === 'video');
    if (!videoTrack || videoTrack.clips.length === 0) return;

    // Find the clip that should be playing at the current time
    const activeClip = videoTrack.clips.find((clip: any) =>
      currentTime >= clip.startTime && currentTime < clip.startTime + clip.duration
    );

    // If we found a different clip than currently selected, switch to it
    if (activeClip && activeClip !== this.selectedClip) {
      console.log('Switching to clip:', activeClip.name, 'at time:', currentTime);
      this.selectedClip = activeClip;
      this.selectedFile = activeClip.file;

      // Update the video preview to show the correct clip at the correct time
      // Note: This would require more complex video switching logic in a real implementation
    }
  }

  /**
   * Notify auto-save service of project changes
   */
  private notifyProjectChange(): void {
    const currentProject = {
      id: 'current-project',
      name: 'Untitled Project',
      tracks: this.tracks,
      mediaFiles: this.mediaFiles,
      settings: {
        resolution: { width: 1920, height: 1080 },
        frameRate: 30,
        duration: this.duration
      },
      timeline: {
        currentTime: this.currentTime,
        zoom: 100,
        selectedClips: this.selectedClips
      }
    };

    this.autosaveService.notifyChange(currentProject);
  }

  /**
   * Manual save project
   */
  async saveProject(): Promise<void> {
    try {
      await this.autosaveService.saveProjectManually();
      console.log('Project saved manually');
    } catch (error) {
      console.error('Failed to save project:', error);
    }
  }

  /**
   * Play timeline from current position with sequential video support
   */
  playTimeline(): void {
    const videoTrack = this.tracks.find(t => t.type === 'video');
    if (!videoTrack || videoTrack.clips.length === 0) {
      console.log('No clips to play');
      return;
    }

    // Sort clips by start time for proper sequential playback
    const sortedClips = [...videoTrack.clips].sort((a: any, b: any) => a.startTime - b.startTime);

    // Find the first clip at or after current time
    const currentClip = sortedClips.find((clip: any) =>
      this.currentTime >= clip.startTime && this.currentTime < clip.startTime + clip.duration
    ) || sortedClips.find((clip: any) => clip.startTime >= this.currentTime);

    if (currentClip) {
      console.log('🎬 STUDIO: Playing timeline starting with clip:', currentClip.name);
      console.log('🎬 STUDIO: Sequential clips in timeline:', sortedClips.map((c: any) => c.name));

      this.selectedClip = currentClip;
      this.selectedFile = currentClip.file;
      this.playback.playing = true;

      // Set up sequential playback for multiple clips
      this.setupSequentialPlayback(sortedClips, currentClip);
    }
  }

  /**
   * Set up automatic sequential playback for multiple clips
   */
  private setupSequentialPlayback(clips: any[], startClip: any): void {
    const startIndex = clips.findIndex(clip => clip.id === startClip.id);
    if (startIndex === -1) return;

    console.log(`🎬 STUDIO: Setting up sequential playback from clip ${startIndex + 1}/${clips.length}`);

    // Store the sequence for automatic progression
    (this as any).playbackSequence = {
      clips: clips,
      currentIndex: startIndex,
      isSequential: true
    };
  }

  /**
   * Handle video end event for sequential playback
   */
  onVideoEnded(): void {
    const sequence = (this as any).playbackSequence;
    if (sequence && sequence.isSequential && sequence.currentIndex < sequence.clips.length - 1) {
      // Move to next clip in sequence
      sequence.currentIndex++;
      const nextClip = sequence.clips[sequence.currentIndex];

      console.log(`🎬 STUDIO: Auto-advancing to next clip: ${nextClip.name} (${sequence.currentIndex + 1}/${sequence.clips.length})`);

      this.selectedClip = nextClip;
      this.selectedFile = nextClip.file;
      this.currentTime = nextClip.startTime;
      this.playback.currentTime = nextClip.startTime;

      // Load and play next video
      this.loadVideoToPreview(nextClip.file);

      // Continue playback after a brief delay
      setTimeout(() => {
        this.playback.playing = true;
      }, 100);
    } else {
      // End of sequence
      console.log('🎬 STUDIO: Sequential playback completed');
      this.playback.playing = false;
      (this as any).playbackSequence = null;
    }
  }

  /**
   * Get timeline statistics
   */
  getTimelineStats(): { totalClips: number; totalDuration: number; tracks: number } {
    const totalClips = this.tracks.reduce((sum, track) => sum + track.clips.length, 0);
    return {
      totalClips,
      totalDuration: this.duration,
      tracks: this.tracks.length
    };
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

  // Enhanced file selection to ensure video preview works
  selectFile(file: MediaDto): void {
    console.log('🎬 SELECTING FILE FOR PREVIEW:', file.title, file);
    this.selectedFile = file;

    // Reset playback state
    this.currentTime = 0;
    this.playback.currentTime = 0;
    this.playback.playing = false;

    // Try to load video for preview
    console.log('🎬 CALLING loadVideoToPreview for:', file.title);
    this.loadVideoToPreview(file);

    // Also update the video source directly for the video-preview component
    console.log('🎬 CURRENT selectedFile.video:', file.video);

    // Force change detection
    setTimeout(() => {
      console.log('🎬 AFTER TIMEOUT - selectedFile.video:', this.selectedFile?.video);
      this.notifyProjectChange();
    }, 100);
  }

  /**
   * Enhanced blob storage error detection
   */
  private isBlobStorageError(error: any): boolean {
    if (!error) return false;

    // Check for 500 status with blob storage error messages
    if (error.status === 500) {
      const errorText = this.getErrorText(error);
      return errorText.includes('Could not find the requested BLOB') ||
             errorText.includes('BLOB') ||
             errorText.includes('blob storage') ||
             errorText.includes('not found in storage') ||
             errorText.includes('AbpException');
    }

    // Check for custom blob storage error flag
    if (error.isBlobStorageError) {
      return true;
    }

    // Check for 404 status (might be converted from blob storage error)
    if (error.status === 404) {
      return true;
    }

    return false;
  }

  /**
   * Extract error text from various error formats
   */
  private getErrorText(error: any): string {
    if (typeof error.error === 'string') {
      return error.error;
    }

    if (error.error && typeof error.error === 'object') {
      return JSON.stringify(error.error);
    }

    if (error.message) {
      return error.message;
    }

    return '';
  }
}
