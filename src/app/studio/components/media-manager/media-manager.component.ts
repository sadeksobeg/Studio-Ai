import { Component, OnInit, Input, Output, EventEmitter, ViewChild, ElementRef, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MediaDto } from '../../../proxy/medias/models';
import { MediaService } from '../../../proxy/medias/media.service';

/**
 * Professional Media Manager Component
 * Handles multi-clip upload, drag-and-drop, thumbnails, and metadata display
 */
@Component({
  selector: 'app-media-manager',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './media-manager.component.html',
  styleUrls: ['./media-manager.component.css']
})
export class MediaManagerComponent implements OnInit, OnChanges {
  @ViewChild('fileInput', { static: false }) fileInput!: ElementRef<HTMLInputElement>;
  @Input() mediaFiles: MediaDto[] = []; // Accept media files from parent component
  @Output() mediaSelected = new EventEmitter<MediaDto>();
  @Output() mediaAddedToTimeline = new EventEmitter<MediaDto>();
  @Output() mediaFilesUpdated = new EventEmitter<MediaDto[]>(); // Emit when files are updated

  // Internal properties
  selectedMedia: MediaDto | null = null;
  selectedMediaList: MediaDto[] = []; // For multi-selection
  uploadProgress: { [key: string]: number } = {};
  isUploading = false;
  dragOverActive = false;

  // View options
  viewMode: 'grid' | 'list' = 'grid';
  sortBy: 'name' | 'date' | 'duration' | 'size' = 'date';
  sortOrder: 'asc' | 'desc' = 'desc';
  searchQuery = '';

  // Supported file types
  supportedVideoTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/avi', 'video/mov'];
  supportedAudioTypes = ['audio/mp3', 'audio/wav', 'audio/ogg', 'audio/aac'];
  supportedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

  constructor(private mediaService: MediaService) {}

  ngOnChanges(changes: SimpleChanges): void {
    // Handle changes to input properties if needed
    if (changes['mediaFiles']) {
      console.log('🎬 MEDIA MANAGER: Media files input changed from parent:', this.mediaFiles?.length || 0);
      // Don't load from API if we have files from parent
      if (this.mediaFiles && this.mediaFiles.length > 0) {
        console.log('🎬 MEDIA MANAGER: Using parent media files, skipping API call');
        // The mediaFiles are already set by the parent, no need to call loadMediaFiles
      }
    }
  }

  ngOnInit(): void {
    console.log('🎬 MEDIA MANAGER: Component initialized');
    // If no media files passed from parent, load them ourselves
    if (!this.mediaFiles || this.mediaFiles.length === 0) {
      console.log('🎬 MEDIA MANAGER: No media files from parent, loading ourselves');
      this.loadMediaFiles();
    } else {
      console.log('🎬 MEDIA MANAGER: Using media files from parent:', this.mediaFiles.length);
    }
  }

  /**
   * Load media files from backend with enhanced metadata
   */
  private loadMediaFiles(): void {
    // Always load sample data first
    this.loadSampleData();

    // Then try to get backend media files and add them
    this.mediaService.getList({
      skipCount: 0,
      maxResultCount: 100,
      sorting: this.getSortString()
    }).subscribe({
      next: (response) => {
        console.log('📡 MEDIA MANAGER: Backend API response received:', response);
        console.log('📡 MEDIA MANAGER: Response type:', typeof response);
        console.log('📡 MEDIA MANAGER: Response keys:', Object.keys(response || {}));

        const backendFiles = (response as any)?.items || [];

        // Debug: Check if response has items but they're empty
        if (response && typeof response === 'object') {
          console.log('🔍 MEDIA MANAGER: Response has items property:', 'items' in response);
          console.log('🔍 MEDIA MANAGER: Items value:', (response as any).items);
          console.log('🔍 MEDIA MANAGER: Items type:', typeof (response as any).items);
        }

        console.log(`🔍 MEDIA MANAGER: Found ${backendFiles.length} backend videos`);
        console.log('🔍 MEDIA MANAGER: Backend files array:', backendFiles);

        if (backendFiles.length > 0) {
          backendFiles.forEach((file: any, index: number) => {
            console.log(`📄 MEDIA MANAGER: Backend video ${index + 1}: "${file.title || 'Untitled'}" (ID: ${file.id})`);
            console.log(`📄 MEDIA MANAGER: File object:`, file);
          });
        }

        if (backendFiles.length > 0) {
          console.log('Adding backend media files to sample videos:', backendFiles.length);

          // Add backend files to the beginning of the list (before sample files)
          // This prioritizes real user content over sample content
          this.mediaFiles = [...backendFiles, ...this.mediaFiles];

          console.log(`📁 MEDIA MANAGER: Combined ${backendFiles.length} backend files with ${this.mediaFiles.length - backendFiles.length} sample files`);
          console.log(`🎬 MEDIA MANAGER: Total files available: ${this.mediaFiles.length}`);

          console.log('🎬 MEDIA MANAGER: Final mediaFiles array:', this.mediaFiles);
          console.log('🎬 MEDIA MANAGER: First 5 files:', this.mediaFiles.slice(0, 5).map(f => ({
            id: f.id,
            title: f.title,
            isBackend: !f.id?.startsWith('sample-')
          })));

          // Re-enhance metadata for all files including new backend files
          this.enhanceMediaMetadata();
        } else {
          console.log('No backend media files found, showing only sample videos');
        }

        // Filtering is handled by the filteredMediaFiles getter
        console.log('Total media files loaded:', this.mediaFiles.length);
        console.log('🔍 MEDIA MANAGER: Filtered media files count:', this.filteredMediaFiles.length);
        console.log('🎬 MEDIA MANAGER: Media files for display:', this.filteredMediaFiles.map(f => ({
          id: f.id,
          title: f.title,
          hasVideo: !!f.video,
          hasThumbnail: !!(f as any).thumbnail
        })));
      },
      error: (error) => {
        // Silent error handling - backend unavailable, continue with sample videos
        console.log('🔄 MEDIA MANAGER: Backend unavailable, using sample videos only');
        console.log(`📺 MEDIA MANAGER: ${this.mediaFiles.length} sample videos available for editing`);

        // Ensure metadata is enhanced for sample videos
        this.enhanceMediaMetadata();
      }
    });
  }

  /**
   * Load sample data for demonstration
   */
  private loadSampleData(): void {
    // Add some mock backend videos for testing
    const mockBackendVideos = [
      {
        id: 'backend-test-1',
        title: 'test',
        description: 'Backend test video',
        video: '',
        creationTime: new Date().toISOString(),
        projectId: '',
        sourceLanguage: 'en',
        destinationLanguage: 'ar'
      },
      {
        id: 'backend-test-2',
        title: 'sadek',
        description: 'Backend sadek video',
        video: '',
        creationTime: new Date().toISOString(),
        projectId: '',
        sourceLanguage: 'en',
        destinationLanguage: 'ar'
      }
    ];

    // Add mock backend videos first
    this.mediaFiles = [...mockBackendVideos];
    // Create sample media files for demonstration with working video URLs
    this.mediaFiles = [
      {
        id: 'sample-1',
        title: 'Sample Video 1.mp4',
        description: 'Big Buck Bunny - Sample video for testing',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        creationTime: new Date().toISOString()
      },
      {
        id: 'sample-2',
        title: 'Sample Video 2.mp4',
        description: 'Elephant Dream - Another sample video',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
        creationTime: new Date().toISOString()
      },
      {
        id: 'sample-3',
        title: 'Sample Video 3.mp4',
        description: 'For Bigger Blazes - Third sample video',
        video: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        creationTime: new Date().toISOString()
      }
    ];

    // Set placeholder metadata and thumbnails for sample videos
    this.mediaFiles.forEach((media, index) => {
      (media as any).duration = 30 + (index * 15); // 30s, 45s, 60s
      (media as any).videoWidth = 1920;
      (media as any).videoHeight = 1080;
      (media as any).aspectRatio = 16/9;
      (media as any).fileSize = this.formatFileSize((30 + index * 15) * 1000000);
      (media as any).isLoadingThumbnail = false;

      // Generate a simple placeholder thumbnail
      this.generatePlaceholderThumbnail(media, index + 1);
    });

    console.log('Sample data loaded:', this.mediaFiles.length, 'files');
    console.log('Sample files:', this.mediaFiles);
  }

  /**
   * Enhance media files with additional metadata
   */
  private enhanceMediaMetadata(): void {
    this.mediaFiles.forEach(media => {
      // Mark as loading thumbnail
      (media as any).isLoadingThumbnail = true;

      if (media.video) {
        this.extractVideoMetadata(media);
      } else {
        // No video URL, try to get from backend
        this.extractVideoMetadata(media);
      }
    });
  }

  /**
   * Extract video metadata including duration, resolution, and thumbnail
   */
  private extractVideoMetadata(media: MediaDto): void {
    // If no video URL, try to get it from the backend
    if (!media.video || media.video.trim() === '') {
      console.log('No video URL found for media:', media.title, 'trying to get from backend');
      this.getVideoUrlFromBackend(media);
      return;
    }

    // Skip metadata extraction for sample videos (they already have placeholders)
    if (media.id && media.id.startsWith('sample-')) {
      console.log('Skipping metadata extraction for sample video:', media.title);
      return;
    }

    console.log('Extracting metadata for video:', media.title);
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.src = media.video;

    const timeout = setTimeout(() => {
      console.warn('Video metadata loading timeout for:', media.title);
      this.setBackendVideoPlaceholder(media);
    }, 10000); // 10 second timeout

    video.addEventListener('loadedmetadata', () => {
      clearTimeout(timeout);
      console.log('Metadata loaded successfully for:', media.title);

      // Store enhanced metadata
      (media as any).duration = video.duration;
      (media as any).videoWidth = video.videoWidth;
      (media as any).videoHeight = video.videoHeight;
      (media as any).aspectRatio = video.videoWidth / video.videoHeight;
      (media as any).fileSize = this.estimateFileSize(video.duration);

      // Generate thumbnail
      this.generateThumbnail(video, media);
    });

    video.addEventListener('error', (e) => {
      clearTimeout(timeout);
      console.warn(`Video loading error for ${media.title}:`, e);
      // Try to get video from backend as fallback
      this.getVideoUrlFromBackend(media);
    });

    video.load();
  }

  /**
   * Get video URL from backend for media without direct video URL
   */
  private getVideoUrlFromBackend(media: MediaDto): void {
    if (!media.id) {
      console.log('No media ID found, setting placeholder for:', media.title);
      this.setPlaceholderThumbnail(media);
      return;
    }

    console.log('Attempting to get video from backend for:', media.title);

    // Try multiple approaches to get the video
    this.tryMultipleVideoSources(media);
  }

  /**
   * Try multiple approaches to get video content from backend
   */
  private tryMultipleVideoSources(media: MediaDto): void {
    // Approach 1: Try download endpoint
    console.log('Trying download endpoint for:', media.title);
    this.mediaService.downloadVideo(media.id).subscribe({
      next: (videoBlob: Blob) => {
        if (videoBlob && videoBlob.size > 0) {
          console.log('Video downloaded successfully via download endpoint for:', media.title, 'Size:', videoBlob.size);
          const videoUrl = URL.createObjectURL(videoBlob);
          (media as any).video = videoUrl;
          (media as any).videoSource = 'download';
          this.extractVideoMetadataFromBlob(media, videoUrl);
          return;
        } else {
          console.warn('Downloaded blob is empty for:', media.title);
          this.tryDirectVideoUrl(media);
        }
      },
      error: (error) => {
        console.warn('Download endpoint failed for:', media.title, 'Status:', error.status, 'Message:', error.message);

        // Enhanced blob storage error detection
        const isBlobStorageError = this.isBlobStorageError(error);

        if (isBlobStorageError) {
          console.warn('BLOB storage error - video file not found in storage for:', media.title);
          this.setPlaceholderThumbnail(media);
        } else if (error.status === 404) {
          console.warn('Video download endpoint not found for:', media.title);
          this.tryDirectVideoUrl(media);
        } else {
          console.warn('Video download failed with error:', error);
          this.tryDirectVideoUrl(media);
        }
      }
    });
  }

  /**
   * Try to construct direct video URL
   */
  private tryDirectVideoUrl(media: MediaDto): void {
    // Approach 2: Try constructing direct video URL
    const possibleUrls = [
      `/api/app/media/${media.id}/video`,
      `/api/app/media/video/${media.id}`,
      `/api/media/${media.id}/video`,
      `/media/${media.id}/video`,
      `/videos/${media.id}.mp4`,
      `/uploads/videos/${media.id}.mp4`
    ];

    console.log('Trying direct video URLs for:', media.title);
    this.tryVideoUrls(media, possibleUrls, 0);
  }

  /**
   * Try video URLs sequentially
   */
  private tryVideoUrls(media: MediaDto, urls: string[], index: number): void {
    if (index >= urls.length) {
      console.warn('All video URL attempts failed for:', media.title);
      this.setBackendVideoPlaceholder(media);
      return;
    }

    const url = urls[index];
    console.log(`Trying video URL ${index + 1}/${urls.length} for ${media.title}:`, url);

    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';

    const timeout = setTimeout(() => {
      console.warn(`Video URL timeout for ${media.title}:`, url);
      this.tryVideoUrls(media, urls, index + 1);
    }, 5000);

    video.addEventListener('loadedmetadata', () => {
      clearTimeout(timeout);
      console.log('Direct video URL successful for:', media.title, 'URL:', url);
      (media as any).video = url;
      (media as any).videoSource = 'direct';
      this.extractVideoMetadata(media);
    });

    video.addEventListener('error', () => {
      clearTimeout(timeout);
      console.warn(`Video URL failed for ${media.title}:`, url);
      this.tryVideoUrls(media, urls, index + 1);
    });

    video.src = url;
    video.load();
  }

  /**
   * Extract metadata from blob URL
   */
  private extractVideoMetadataFromBlob(media: MediaDto, videoUrl: string): void {
    const video = document.createElement('video');
    video.src = videoUrl;

    video.addEventListener('loadedmetadata', () => {
      // Store enhanced metadata
      (media as any).duration = video.duration;
      (media as any).videoWidth = video.videoWidth;
      (media as any).videoHeight = video.videoHeight;
      (media as any).aspectRatio = video.videoWidth / video.videoHeight;
      (media as any).fileSize = this.estimateFileSize(video.duration);

      // Generate thumbnail
      this.generateThumbnail(video, media);
    });

    video.addEventListener('error', (e) => {
      console.error(`Error loading blob metadata for ${media.title}:`, e);
      this.setPlaceholderThumbnail(media);
    });

    video.load();
  }

  /**
   * Set placeholder thumbnail for videos that can't be loaded
   */
  private setPlaceholderThumbnail(media: MediaDto): void {
    // Create a simple placeholder thumbnail
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (ctx) {
      canvas.width = 160;
      canvas.height = 90;

      // Draw a simple video placeholder
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#666';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('VIDEO', canvas.width / 2, canvas.height / 2);

      (media as any).thumbnail = canvas.toDataURL('image/jpeg', 0.8);
      (media as any).isLoadingThumbnail = false;
    }
  }

  /**
   * Generate placeholder thumbnail for sample videos
   */
  private generatePlaceholderThumbnail(media: MediaDto, videoNumber: number): void {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (ctx) {
      canvas.width = 160;
      canvas.height = 90;

      // Create a gradient background
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      const colors = ['#4a90e2', '#7b68ee', '#ff6b6b'];
      gradient.addColorStop(0, colors[(videoNumber - 1) % colors.length]);
      gradient.addColorStop(1, '#2c3e50');

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Add play button
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2 - 15, canvas.height / 2 - 12);
      ctx.lineTo(canvas.width / 2 + 15, canvas.height / 2);
      ctx.lineTo(canvas.width / 2 - 15, canvas.height / 2 + 12);
      ctx.closePath();
      ctx.fill();

      // Add video number
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`${videoNumber}`, canvas.width / 2, canvas.height - 10);

      (media as any).thumbnail = canvas.toDataURL('image/jpeg', 0.8);
    }
  }

  /**
   * Set placeholder for backend videos that couldn't be loaded
   */
  private setBackendVideoPlaceholder(media: MediaDto): void {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (ctx) {
      canvas.width = 160;
      canvas.height = 90;

      // Create a different style for backend videos
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, '#34495e');
      gradient.addColorStop(1, '#2c3e50');

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Add database icon
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '20px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('🗃️', canvas.width / 2, canvas.height / 2 - 5);

      // Add "Backend" label
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = '10px Arial';
      ctx.fillText('BACKEND', canvas.width / 2, canvas.height - 8);

      (media as any).thumbnail = canvas.toDataURL('image/jpeg', 0.8);
      (media as any).isLoadingThumbnail = false;

      // Set some default metadata for backend videos
      (media as any).duration = 60; // Default 1 minute
      (media as any).videoWidth = 1920;
      (media as any).videoHeight = 1080;
      (media as any).aspectRatio = 16/9;
      (media as any).fileSize = this.formatFileSize(60 * 1000000); // Estimate 1MB per second
    }
  }

  /**
   * Set placeholder for videos that are missing from blob storage
   */
  private setMissingVideoPlaceholder(media: MediaDto, reason: string): void {
    console.log('Setting missing video placeholder for:', media.title, 'Reason:', reason);

    // Set enhanced metadata for missing videos
    (media as any).duration = 0; // Unknown duration
    (media as any).videoWidth = 1920;
    (media as any).videoHeight = 1080;
    (media as any).aspectRatio = 16/9;
    (media as any).fileSize = 'Unknown';
    (media as any).isLoadingThumbnail = false;
    (media as any).videoSource = 'missing';
    (media as any).errorReason = reason;

    // Create a warning-style placeholder thumbnail
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // Warning gradient background
      const gradient = ctx.createLinearGradient(0, 0, 320, 180);
      gradient.addColorStop(0, '#e74c3c');
      gradient.addColorStop(1, '#c0392b');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 320, 180);

      // Warning icon
      ctx.fillStyle = '#ffffff';
      ctx.font = '48px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('⚠️', 160, 80);

      // Missing label
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px Arial';
      ctx.fillText('Video Missing', 160, 110);

      // Media title (truncated)
      ctx.fillStyle = '#ffebee';
      ctx.font = '12px Arial';
      const title = media.title || 'Untitled';
      const truncatedTitle = title.length > 25 ? title.substring(0, 22) + '...' : title;
      ctx.fillText(truncatedTitle, 160, 130);

      // Error reason
      ctx.fillStyle = '#ffcdd2';
      ctx.font = '10px Arial';
      const truncatedReason = reason.length > 35 ? reason.substring(0, 32) + '...' : reason;
      ctx.fillText(truncatedReason, 160, 150);

      (media as any).thumbnail = canvas.toDataURL();
    }

    console.log('Missing video placeholder set for:', media.title);
  }

  /**
   * Check if thumbnail is currently loading for a media item
   */
  isLoadingThumbnail(media: MediaDto): boolean {
    return !(media as any).thumbnail && !!(media as any).isLoadingThumbnail;
  }

  /**
   * Handle thumbnail loading errors
   */
  onThumbnailError(event: any, media: MediaDto): void {
    console.error('Thumbnail loading error for media:', media.title);
    this.setPlaceholderThumbnail(media);
  }

  /**
   * Get thumbnail URL for media item
   */
  getThumbnail(media: MediaDto): string | null {
    return (media as any).thumbnail || null;
  }

  /**
   * Check if video is from backend
   */
  isBackendVideo(media: MediaDto): boolean {
    // Backend videos have real IDs (not starting with 'sample-')
    return media.id && !media.id.startsWith('sample-');
  }

  /**
   * Check if video is a sample video
   */
  isSampleVideo(media: MediaDto): boolean {
    // Sample videos have IDs starting with 'sample-'
    return media.id && media.id.startsWith('sample-');
  }

  /**
   * Get video source label for display
   */
  getVideoSourceLabel(media: MediaDto): string {
    if (this.isBackendVideo(media)) {
      return 'YOUR VIDEO';
    } else if (this.isSampleVideo(media)) {
      return 'SAMPLE';
    }
    return 'VIDEO';
  }

  /**
   * Get duration for media item
   */
  getDuration(media: MediaDto): number | null {
    return (media as any).duration || null;
  }

  /**
   * Get video width for media item
   */
  getVideoWidth(media: MediaDto): number | null {
    return (media as any).videoWidth || null;
  }

  /**
   * Get video height for media item
   */
  getVideoHeight(media: MediaDto): number | null {
    return (media as any).videoHeight || null;
  }

  /**
   * Get file size for media item
   */
  getFileSize(media: MediaDto): string | null {
    return (media as any).fileSize || null;
  }

  /**
   * Generate thumbnail for video
   */
  private generateThumbnail(video: HTMLVideoElement, media: MediaDto): void {
    video.currentTime = Math.min(2, video.duration / 4); // Seek to 25% or 2 seconds

    video.addEventListener('seeked', () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (ctx) {
        canvas.width = 160;
        canvas.height = 90;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Store thumbnail as base64
        (media as any).thumbnail = canvas.toDataURL('image/jpeg', 0.8);
        (media as any).isLoadingThumbnail = false;

        console.log('Thumbnail generated for:', media.title);
      }
    }, { once: true });
  }

  /**
   * Estimate file size based on duration (rough calculation)
   */
  private estimateFileSize(duration: number): string {
    const estimatedBytes = duration * 1000000; // Rough estimate: 1MB per second
    return this.formatFileSize(estimatedBytes);
  }

  /**
   * Format file size for display
   */
  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Handle file input change for multi-file upload
   */
  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.handleFileUpload(Array.from(input.files));
    }
  }

  /**
   * Handle drag and drop events
   */
  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOverActive = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOverActive = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOverActive = false;

    const files = event.dataTransfer?.files;
    if (files) {
      this.handleFileUpload(Array.from(files));
    }
  }

  /**
   * Handle multiple file upload with progress tracking
   */
  private handleFileUpload(files: File[]): void {
    const validFiles = files.filter(file => this.isValidFileType(file));
    
    if (validFiles.length === 0) {
      alert('Please select valid video, audio, or image files.');
      return;
    }

    this.isUploading = true;
    
    validFiles.forEach(file => {
      this.uploadProgress[file.name] = 0;
      this.uploadFile(file);
    });
  }

  /**
   * Check if file type is supported
   */
  private isValidFileType(file: File): boolean {
    return [...this.supportedVideoTypes, ...this.supportedAudioTypes, ...this.supportedImageTypes]
      .includes(file.type);
  }

  /**
   * Upload individual file with progress tracking
   */
  private uploadFile(file: File): void {
    // Simulate upload progress (replace with actual upload logic)
    const interval = setInterval(() => {
      this.uploadProgress[file.name] += 10;
      
      if (this.uploadProgress[file.name] >= 100) {
        clearInterval(interval);
        this.completeFileUpload(file);
      }
    }, 200);
  }

  /**
   * Complete file upload and add to media list
   */
  private completeFileUpload(file: File): void {
    // Create media object (replace with actual backend integration)
    const newMedia: MediaDto = {
      id: Date.now().toString(),
      title: file.name,
      description: `Uploaded ${file.type}`,
      video: URL.createObjectURL(file), // Temporary URL
      creationTime: new Date().toISOString()
    };

    this.mediaFiles.unshift(newMedia);
    this.extractVideoMetadata(newMedia);
    
    delete this.uploadProgress[file.name];
    
    // Check if all uploads are complete
    if (Object.keys(this.uploadProgress).length === 0) {
      this.isUploading = false;
    }
  }

  /**
   * Get sort string for API
   */
  private getSortString(): string {
    const direction = this.sortOrder === 'asc' ? '' : ' desc';
    return `${this.sortBy}${direction}`;
  }

  /**
   * Format duration for display
   */
  formatDuration(seconds: number): string {
    if (!seconds) return '0:00';
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  /**
   * Get filtered and sorted media files
   */
  get filteredMediaFiles(): MediaDto[] {
    let filtered = this.mediaFiles;

    // Apply search filter
    if (this.searchQuery) {
      filtered = filtered.filter(media => 
        media.title?.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        media.description?.toLowerCase().includes(this.searchQuery.toLowerCase())
      );
    }

    // Apply sorting
    return filtered.sort((a, b) => {
      let aValue: any, bValue: any;
      
      switch (this.sortBy) {
        case 'name':
          aValue = a.title || '';
          bValue = b.title || '';
          break;
        case 'date':
          aValue = new Date(a.creationTime || 0);
          bValue = new Date(b.creationTime || 0);
          break;
        case 'duration':
          aValue = (a as any).duration || 0;
          bValue = (b as any).duration || 0;
          break;
        case 'size':
          aValue = (a as any).fileSize || '0';
          bValue = (b as any).fileSize || '0';
          break;
        default:
          return 0;
      }

      if (this.sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });
  }

  // Event handlers
  openFileDialog(): void {
    this.fileInput.nativeElement.click();
  }

  selectMedia(media: MediaDto, event?: MouseEvent): void {
    const isMultiSelect = event && (event.ctrlKey || event.metaKey);

    if (isMultiSelect) {
      // Multi-selection with Ctrl/Cmd
      const index = this.selectedMediaList.findIndex(m => m.id === media.id);
      if (index >= 0) {
        // Deselect if already selected
        this.selectedMediaList.splice(index, 1);
        this.selectedMedia = this.selectedMediaList.length > 0 ? this.selectedMediaList[0] : null;
      } else {
        // Add to selection
        this.selectedMediaList.push(media);
        this.selectedMedia = media;
      }
    } else {
      // Single selection
      this.selectedMedia = media;
      this.selectedMediaList = [media];
    }

    console.log(`🎬 MEDIA MANAGER: Selected ${this.selectedMediaList.length} media files:`,
      this.selectedMediaList.map(m => m.title));

    this.mediaSelected.emit(media);
  }

  isMediaSelected(media: MediaDto): boolean {
    return this.selectedMediaList.some(m => m.id === media.id);
  }

  addToTimeline(media: MediaDto): void {
    this.mediaAddedToTimeline.emit(media);
  }

  /**
   * Add multiple selected videos to timeline sequentially
   */
  addSelectedToTimeline(): void {
    if (this.selectedMediaList.length === 0) {
      console.log('🎬 MEDIA MANAGER: No videos selected for timeline');
      return;
    }

    console.log(`🎬 MEDIA MANAGER: Adding ${this.selectedMediaList.length} videos to timeline sequentially`);

    // Sort selected media by their order in the original list for consistent sequencing
    const sortedSelection = this.selectedMediaList.sort((a, b) => {
      const indexA = this.mediaFiles.findIndex(m => m.id === a.id);
      const indexB = this.mediaFiles.findIndex(m => m.id === b.id);
      return indexA - indexB;
    });

    // Emit each video for sequential addition
    sortedSelection.forEach((media, index) => {
      console.log(`🎬 MEDIA MANAGER: Adding video ${index + 1}/${sortedSelection.length}: ${media.title}`);
      setTimeout(() => {
        this.mediaAddedToTimeline.emit(media);
      }, index * 100); // Small delay to ensure proper sequencing
    });

    // Clear selection after adding to timeline
    this.clearSelection();
  }

  /**
   * Clear all selected media
   */
  clearSelection(): void {
    this.selectedMediaList = [];
    this.selectedMedia = null;
    console.log('🎬 MEDIA MANAGER: Selection cleared');
  }

  deleteMedia(media: MediaDto): void {
    if (confirm(`Are you sure you want to delete "${media.title}"?`)) {
      this.mediaFiles = this.mediaFiles.filter(m => m.id !== media.id);
    }
  }

  toggleViewMode(): void {
    this.viewMode = this.viewMode === 'grid' ? 'list' : 'grid';
  }

  updateSort(sortBy: string): void {
    if (this.sortBy === sortBy) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = sortBy as any;
      this.sortOrder = 'desc';
    }
  }

  /**
   * Track by function for ngFor optimization
   */
  trackByMediaId(index: number, media: MediaDto): string {
    return media.id || index.toString();
  }

  /**
   * Get media type icon based on file type
   */
  getMediaTypeIcon(media: MediaDto): string {
    if (media.video) return '🎬';
    // Add logic for audio and image types when available
    return '📄';
  }

  /**
   * Get media type string
   */
  getMediaType(media: MediaDto): string {
    if (media.video) return 'Video';
    // Add logic for audio and image types when available
    return 'File';
  }

  /**
   * Format date for display
   */
  formatDate(dateString: string | undefined): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString();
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
