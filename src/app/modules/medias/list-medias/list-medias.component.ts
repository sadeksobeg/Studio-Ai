import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { TimelineService } from 'src/app/studio/services/timeline.service';
import { PagedAndSortedResultRequestDto } from '@abp/ng.core';
import { MediaDto, MediaService } from '@proxy/medias';
import { ProjectDto, ProjectService } from '@proxy/projects';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';
import { Router } from '@angular/router';

@Component({
  selector: 'app-list-medias',
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './list-medias.component.html',
  styleUrls: ['./list-medias.component.scss']
})
export class ListMediasComponent implements OnInit {
  @ViewChild('videoUploadInput', { static: false }) videoUploadInput!: ElementRef<HTMLInputElement>;

  media: MediaDto[] = [];
  filteredVideos: MediaDto[] = [];
  projects: ProjectDto[] = [];
  selectedMedia: MediaDto | null = null;
  
  // Search and filter
  searchQuery: string = '';
  selectedLanguageFilter: string = '';
  selectedProjectFilter: string = '';
  
  // Loading states
  isLoading: boolean = false;
  isLoadingMore: boolean = false;
  isVideoLoading: boolean = false;
  isUploadingVideo: boolean = false;
  
  // Modal states
  showVideoModal: boolean = false;
  
  // Video player states
  videoError: boolean = false;
  videoErrorMessage: string = '';
  videoUrl: string = '';
  
  // Pagination
  hasMoreItems: boolean = true;
  
  // Video metadata
  videoMetadata = {
    duration: 0,
    resolution: ''
  };

  // Upload state
  currentUploadMedia: MediaDto | null = null;
  
  input: PagedAndSortedResultRequestDto = {
    maxResultCount: 12,
    skipCount: 0,
    sorting: 'creationTime desc'
  };

  // Language mapping for better display
  private languageMap: { [key: string]: string } = {
    'en': 'English',
    'es': 'Spanish',
    'fr': 'French',
    'de': 'German',
    'it': 'Italian',
    'pt': 'Portuguese',
    'ru': 'Russian',
    'ja': 'Japanese',
    'ko': 'Korean',
    'zh': 'Chinese',
    'ar': 'Arabic',
    'hi': 'Hindi'
  };

  constructor(
    private mediasService: MediaService,
    private projectService: ProjectService,
    private router: Router,
    private timelineService: TimelineService
  ) {}
  addToTimeline(media: MediaDto): void {
    // Find the first video track or create one
    const timeline = this.timelineService['timelineSubject'].value;
    let track = timeline.videoTracks[0];
    if (!track) {
      this.timelineService.addVideoTrack();
      track = this.timelineService['timelineSubject'].value.videoTracks[0];
    }

    // Create a VideoClip from MediaDto
    const newClip = {
      id: 'clip_' + Date.now(),
      name: media.title || 'Untitled',
      resource: media.video || '',
      in: 0,
      out: 10, // or set based on media duration if available
      start: 0,
      duration: 10, // or set based on media duration if available
      trackIndex: 0,
      selected: false,
      filters: [],
      properties: {
        position: { x: 0, y: 0 },
        scale: { x: 1, y: 1 },
        rotation: 0,
        opacity: 1,
        blend_mode: 'normal'
      }
    };

    this.timelineService.addClipToTrack(newClip, track.id);
  }

  ngOnInit(): void {
    this.loadMedia();
    this.loadProjects();
  }

  loadMedia(): void {
    this.isLoading = true;
    this.mediasService.getList(this.input).subscribe({
      next: response => {
        this.isLoading = false;
        console.log('Media List API Response:', response);
        if (response && response.items) {
          this.media = response.items;
          this.applyFilters();
          this.hasMoreItems = response.items.length === this.input.maxResultCount;
          console.log('Loaded media items:', this.media.length);
        } else {
          console.log('No items in the media list response');
          this.hasMoreItems = false;
        }
      },
      error: error => {
        this.isLoading = false;
        console.error('Error fetching media list:', error);
        this.showMessage('Failed to load media list', 'error');
        this.hasMoreItems = false;
      }
    });
  }

  loadProjects(): void {
    this.projectService.getList({
      maxResultCount: 100,
      skipCount: 0,
      sorting: 'title'
    }).subscribe({
      next: (response) => {
        this.projects = response.items || [];
      },
      error: (error) => {
        console.error('Error loading projects:', error);
      }
    });
  }

  loadMore(): void {
    if (this.isLoadingMore || !this.hasMoreItems) return;
    
    this.isLoadingMore = true;
    this.input.skipCount += this.input.maxResultCount;
    
    this.mediasService.getList(this.input).subscribe({
      next: response => {
        this.isLoadingMore = false;
        console.log('Load More Media API Response:', response);
        if (response && response.items) {
          this.media = [...this.media, ...response.items];
          this.applyFilters();
          this.hasMoreItems = response.items.length === this.input.maxResultCount;
        } else {
          this.hasMoreItems = false;
        }
      },
      error: error => {
        this.isLoadingMore = false;
        console.error('Error loading more media:', error);
        this.showMessage('Failed to load more media', 'error');
      }
    });
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  applyFilters(): void {
    let filtered = [...this.media];

    // Apply search filter
    if (this.searchQuery.trim()) {
      const query = this.searchQuery.toLowerCase();
      filtered = filtered.filter(media =>
        media.title?.toLowerCase().includes(query) ||
        media.description?.toLowerCase().includes(query)
      );
    }

    // Apply language filter
    if (this.selectedLanguageFilter) {
      filtered = filtered.filter(media =>
        media.sourceLanguage === this.selectedLanguageFilter ||
        media.destinationLanguage === this.selectedLanguageFilter
      );
    }

    // Apply project filter
    if (this.selectedProjectFilter) {
      filtered = filtered.filter(media =>
        media.projectId === this.selectedProjectFilter
      );
    }

    this.filteredVideos = filtered;
  }

  refreshMediaList(): void {
    this.input.skipCount = 0;
    this.media = [];
    this.filteredVideos = [];
    this.loadMedia();
    this.showMessage('Media list refreshed', 'success');
  }

  navigateToCreateMedia(): void {
    this.router.navigate(['/media/create']);
  }

  viewMedia(media: MediaDto): void {
    console.log('Viewing media:', media);
    this.selectedMedia = media;
    this.showVideoModal = true;
    this.resetVideoMetadata();
    this.resetVideoState();
    
    // Try to load video
    this.loadVideoFromBackend(media.id);
  }

  private loadVideoFromBackend(mediaId: string): void {
    console.log('Loading video from backend for media ID:', mediaId);
    this.isVideoLoading = true;
    this.videoError = false;
    this.videoErrorMessage = '';
    
    // Use direct video URL if available, but validate it first
    if (this.selectedMedia?.video && this.selectedMedia.video.trim() !== '') {
      console.log('Loading video from URL:', this.selectedMedia.video);
      this.videoUrl = this.selectedMedia.video;

      // Check if the video property contains just a filename (blob name) instead of a full URL
      const videoUrl = this.selectedMedia.video;
      if (!videoUrl.startsWith('http://') && !videoUrl.startsWith('https://') && !videoUrl.startsWith('blob:')) {
        console.log('Video property contains filename/blob name, not a URL. Downloading from backend instead:', videoUrl);
        // Skip direct URL loading and go straight to backend download
        this.downloadVideoFromBackend(mediaId);
        return;
      }

      this.isVideoLoading = true; // Set loading state while testing the video

      // Test if the video URL is accessible before showing it
      const testVideo = document.createElement('video');
      testVideo.crossOrigin = 'anonymous';

      const timeout = setTimeout(() => {
        console.log('Video loading timeout - showing error state');
        this.isVideoLoading = false;
        this.videoError = true;
        this.videoErrorMessage = 'Video loading timed out. Click "Test with Sample Video" to see a working example.';
        this.showMessage('Video loading timed out', 'error');
      }, 3000);

      testVideo.addEventListener('loadedmetadata', () => {
        clearTimeout(timeout);
        console.log('Video metadata loaded successfully');
        this.isVideoLoading = false;
        this.videoError = false;

        // Force video element to reload with new URL
        setTimeout(() => {
          const videoElement = document.querySelector('.modal-video-player') as HTMLVideoElement;
          if (videoElement) {
            videoElement.src = this.videoUrl;
            videoElement.load();
          }
        }, 100);
      });

      testVideo.addEventListener('error', (e) => {
        clearTimeout(timeout);
        console.log('Video loading failed:', e);
        this.isVideoLoading = false;
        this.videoError = true;
        this.videoErrorMessage = 'Video file not found or cannot be loaded. Click "Test with Sample Video" to see a working example.';
        this.showMessage('Video file not accessible', 'error');
      });

      testVideo.src = videoUrl;
      testVideo.load();
    } else {
      // No direct video URL available, try backend download
      this.downloadVideoFromBackend(mediaId);
    }
  }

  /**
   * Download video from backend and create blob URL
   */
  private downloadVideoFromBackend(mediaId: string): void {
    console.log('Downloading video from backend for media ID:', mediaId);

    // Set a timeout to prevent infinite loading
    const loadingTimeout = setTimeout(() => {
      console.warn('Video download timeout after 30 seconds');
      this.isVideoLoading = false;
      this.videoError = true;
      this.videoErrorMessage = 'Video download timed out. Click "Test with Sample Video" to see a working example.';
      this.showMessage('Video download timed out', 'warning');
    }, 30000);

    this.mediasService.downloadVideo(mediaId).subscribe({
      next: (videoBlob: Blob) => {
        clearTimeout(loadingTimeout);
        console.log('Video downloaded successfully from backend:', videoBlob);

        if (videoBlob && videoBlob.size > 0) {
          console.log('Creating blob URL for video, size:', videoBlob.size, 'type:', videoBlob.type);

          // Create a blob URL for the video
          this.videoUrl = URL.createObjectURL(videoBlob);
          console.log('Blob URL created:', this.videoUrl);

          // Set video URL first, then stop loading to show the video element
          this.videoError = false;
          this.videoErrorMessage = '';
          this.isVideoLoading = false; // Stop loading so video element appears

          // Wait for Angular to render the video element, then set up event listeners
          setTimeout(() => {
            const videoElement = document.querySelector('.modal-video-player') as HTMLVideoElement;
            if (videoElement) {
              console.log('Video element found, setting up event listeners');

              // Add event listeners to debug video loading
              videoElement.addEventListener('loadstart', () => {
                console.log('Video loadstart event fired');
              });

              videoElement.addEventListener('loadedmetadata', () => {
                console.log('Video metadata loaded successfully');
              });

              videoElement.addEventListener('canplay', () => {
                console.log('Video can play');
              });

              videoElement.addEventListener('error', (e) => {
                console.error('Video element error:', e);
                this.videoError = true;
                this.videoErrorMessage = 'Error loading video from blob URL';
              });

              // The video should start loading automatically due to [src] binding
              console.log('Video element src should be set by Angular binding to:', this.videoUrl);
            } else {
              console.error('Video element not found in DOM after timeout');
            }
          }, 200);

          this.showMessage('Video blob URL created successfully!', 'success');
        } else {
          // Empty blob received
          this.isVideoLoading = false;
          this.videoError = true;
          this.videoErrorMessage = 'Empty video file received from server. Click "Test with Sample Video" to see a working example.';
          this.showMessage('Empty video file received', 'warning');
        }
      },
      error: (error) => {
        clearTimeout(loadingTimeout);
        console.error('Backend video download failed:', error);

        let errorMessage = 'Failed to load video from server';

        // Handle different types of errors with more specific messages
        if (error.status === 404) {
          errorMessage = 'Video file not found on server. The file may have been deleted or moved.';
        } else if (error.status === 500) {
          // Check if it's a blob storage error
          const errorDetails = error.error?.message || error.message || '';
          console.log('Server error details:', errorDetails);

          if (errorDetails.includes('not found in storage') || errorDetails.includes('BLOB')) {
            errorMessage = 'Video file not found in blob storage. The file may have been deleted or moved.';
          } else if (errorDetails.includes('TaskCanceledException') || errorDetails.includes('canceled')) {
            errorMessage = 'Video download timed out. The file may be too large or blob storage is unavailable.';
          } else {
            errorMessage = 'Server error while loading video. Please check server logs for details.';
          }
        } else if (error.status === 0) {
          errorMessage = 'Network error: Cannot connect to server. Please check your connection.';
        } else if (error.message) {
          errorMessage = error.message;
        }

        // Always provide the sample video option
        errorMessage += ' Click "Test with Sample Video" to see a working example.';

        this.isVideoLoading = false;
        this.videoError = true;
        this.videoErrorMessage = errorMessage;
        this.showMessage('Failed to load video from backend', 'error');
      }
    });
  }

  downloadVideo(media?: MediaDto): void {
    const targetMedia = media || this.selectedMedia;
    if (!targetMedia) return;
    
    this.showMessage('Starting download...', 'info');
    
    // Try direct download first
    if (targetMedia.video && targetMedia.video.trim() !== '') {
      // Create download link for direct URL
      const link = document.createElement('a');
      link.href = targetMedia.video;
      link.download = `${targetMedia.title || 'video'}.mp4`;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      this.showMessage('Video download started!', 'success');
    } else {
      // Fallback to download endpoint
      this.mediasService.downloadVideo(targetMedia.id).subscribe({
        next: (videoBlob: Blob) => {
          // Create download link
          const url = URL.createObjectURL(videoBlob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${targetMedia.title || 'video'}.mp4`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
          
          this.showMessage('Video downloaded successfully!', 'success');
        },
        error: (error) => {
          console.error('Download failed:', error);

          // Enhanced blob storage error detection
          const isBlobStorageError = this.isBlobStorageError(error);

          if (isBlobStorageError) {
            this.showMessage('Video file not found in storage - cannot download', 'error');
          } else {
            this.showMessage('Failed to download video', 'error');
          }
        }
      });
    }
  }

  /**
   * Upload video file for existing media record
   */
  uploadVideoForMedia(media: MediaDto): void {
    if (this.isUploadingVideo) {
      return;
    }

    // Store the media for which we're uploading
    this.currentUploadMedia = media;

    // Trigger file selection using ViewChild
    this.videoUploadInput.nativeElement.click();
  }

  /**
   * Handle file selection from the hidden input
   */
  onVideoUploadSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (file && this.currentUploadMedia) {
      this.handleVideoUpload(this.currentUploadMedia, file);
    }

    // Reset the input value so the same file can be selected again
    input.value = '';
    this.currentUploadMedia = null;
  }

  /**
   * Handle the actual video upload process
   */
  private async handleVideoUpload(media: MediaDto, file: File): Promise<void> {
    // Validate file type
    if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
      this.showMessage('Please select a valid video or audio file.', 'error');
      return;
    }

    // Validate file size (1GB limit)
    const maxSize = 1000 * 1024 * 1024; // 1GB in bytes
    if (file.size > maxSize) {
      this.showMessage('File size must be less than 1GB.', 'error');
      return;
    }

    try {
      this.isUploadingVideo = true;
      this.showMessage('Uploading video file...', 'info');

      // Create FormData for file upload
      const formData = new FormData();
      formData.append('video', file, file.name);

      // Upload video using the backend API
      const updatedMedia = await new Promise<MediaDto>((resolve, reject) => {
        this.mediasService.uploadVideo(media.id, formData).subscribe({
          next: (result) => resolve(result),
          error: (error) => reject(error)
        });
      });

      if (updatedMedia) {
        // Update the media in our local array
        const index = this.media.findIndex(m => m.id === media.id);
        if (index !== -1) {
          this.media[index] = updatedMedia;
        }

        // Update filtered videos as well
        const filteredIndex = this.filteredVideos.findIndex(m => m.id === media.id);
        if (filteredIndex !== -1) {
          this.filteredVideos[filteredIndex] = updatedMedia;
        }

        this.showMessage(`Video uploaded successfully for "${media.title}"!`, 'success');
        console.log('Video uploaded successfully:', updatedMedia);
      }

    } catch (error) {
      console.error('Video upload failed:', error);

      let errorMessage = 'Failed to upload video file';
      if (error.status === 413) {
        errorMessage = 'File too large. Please select a smaller video file.';
      } else if (error.status === 415) {
        errorMessage = 'Unsupported file format. Please select a valid video file.';
      } else if (error.message) {
        errorMessage = error.message;
      }

      this.showMessage(errorMessage, 'error');
    } finally {
      this.isUploadingVideo = false;
    }
  }

  editMedia(media: MediaDto): void {
    this.router.navigate(['/media/edit', media.id]);
  }

  editSelectedMedia(): void {
    if (this.selectedMedia) {
      this.router.navigate(['/media/edit', this.selectedMedia.id]);
      this.closeVideoModal();
    }
  }

  deleteMedia(mediaId: string): void {
    Swal.fire({
      title: 'Are you sure?',
      text: 'This action cannot be undone!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    }).then((result) => {
      if (result.isConfirmed) {
        this.mediasService.delete(mediaId).subscribe({
          next: () => {
            this.media = this.media.filter(m => m.id !== mediaId);
            this.applyFilters();
            Swal.fire('Deleted!', 'The media has been deleted.', 'success');
          },
          error: (err) => {
            Swal.fire('Error', 'Something went wrong while deleting.', 'error');
            console.error('Delete failed:', err);
          }
        });
      }
    });
  }

  closeVideoModal(): void {
    this.showVideoModal = false;
    this.selectedMedia = null;
    
    // Clean up blob URL to prevent memory leaks
    if (this.videoUrl && this.videoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.videoUrl);
    }
    this.videoUrl = '';
    
    this.resetVideoMetadata();
    this.resetVideoState();
  }

  // Video event handlers
  onVideoLoadStart(): void {
    this.isVideoLoading = true;
    this.videoError = false;
    this.videoErrorMessage = '';
  }

  onVideoCanPlay(): void {
    this.isVideoLoading = false;
  }

  onVideoLoaded(event: Event): void {
    const video = event.target as HTMLVideoElement;
    this.isVideoLoading = false;
    this.videoMetadata.duration = video.duration;
    this.videoMetadata.resolution = `${video.videoWidth}x${video.videoHeight}`;
    console.log('Video loaded successfully:', {
      duration: video.duration,
      resolution: `${video.videoWidth}x${video.videoHeight}`,
      src: video.src
    });
  }

  onVideoError(event: Event): void {
    const video = event.target as HTMLVideoElement;
    this.isVideoLoading = false;
    this.videoError = true;
    
    // Get more specific error information
    const error = video.error;
    let errorMessage = 'Unknown error occurred';
    
    if (error) {
      switch (error.code) {
        case error.MEDIA_ERR_ABORTED:
          errorMessage = 'Video loading was aborted';
          break;
        case error.MEDIA_ERR_NETWORK:
          errorMessage = 'Network error occurred while loading video';
          break;
        case error.MEDIA_ERR_DECODE:
          errorMessage = 'Video format not supported or corrupted';
          break;
        case error.MEDIA_ERR_SRC_NOT_SUPPORTED:
          errorMessage = 'Video source not supported or not found';
          break;
        default:
          errorMessage = 'Unknown video error';
      }
    }
    
    this.videoErrorMessage = errorMessage;
    console.error('Video loading error:', {
      error: error,
      message: errorMessage,
      src: video.src,
      selectedMedia: this.selectedMedia
    });
    this.showMessage(`Failed to load video: ${errorMessage}`, 'error');
  }

  onVideoThumbnailError(event: Event, media: MediaDto): void {
    console.error('Video thumbnail failed to load:', media.title, media.video);
    const videoElement = event.target as HTMLVideoElement;
    videoElement.style.display = 'none';
  }

  onThumbnailLoaded(event: Event): void {
    const video = event.target as HTMLVideoElement;
    // Set video to first frame for thumbnail
    video.currentTime = 1;
  }

  testWithSampleVideo(): void {
    if (this.selectedMedia) {
      console.log('Loading sample video for testing...');

      // Reset states
      this.isVideoLoading = true;
      this.videoError = false;
      this.videoErrorMessage = '';

      // Use a working sample video URL
      this.videoUrl = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
      this.showMessage('Loading sample video...', 'info');

      // Force video element to reload
      setTimeout(() => {
        const videoElement = document.querySelector('.modal-video-player') as HTMLVideoElement;
        if (videoElement) {
          videoElement.src = this.videoUrl;
          videoElement.load();

          // Set loading to false after a short delay to show the video
          setTimeout(() => {
            this.isVideoLoading = false;
            this.showMessage('Sample video loaded successfully!', 'success');
          }, 1000);
        }
      }, 100);
    }
  }

  // Utility methods
  formatDuration(seconds: number): string {
    if (!seconds || isNaN(seconds)) return 'Unknown';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  formatDate(dateString: string): string {
    if (!dateString) return 'Unknown';
    
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  getLanguageName(languageCode?: string): string {
    if (!languageCode) return 'Not specified';
    return this.languageMap[languageCode] || languageCode;
  }

  getUrlType(url?: string): string {
    if (!url) return 'Empty/Null';
    if (url.startsWith('http://') || url.startsWith('https://')) return 'HTTP URL';
    if (url.startsWith('blob:')) return 'Blob URL';
    if (url.startsWith('data:')) return 'Data URL';
    if (url.startsWith('/')) return 'Absolute Path';
    if (url.includes('://')) return 'Other Protocol';
    return 'Relative Path';
  }

  trackByMediaId(_index: number, media: MediaDto): string {
    return media.id;
  }

  private resetVideoMetadata(): void {
    this.videoMetadata = {
      duration: 0,
      resolution: ''
    };
  }

  private resetVideoState(): void {
    this.isVideoLoading = false;
    this.videoError = false;
    this.videoErrorMessage = '';
  }

  private showMessage(message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info'): void {
    const toast = document.createElement('div');
    toast.textContent = message;
    
    const colors = {
      success: '#10b981',
      error: '#ef4444',
      warning: '#f59e0b',
      info: '#3b82f6'
    };
    
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${colors[type]};
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      z-index: 10000;
      font-size: 14px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      transition: opacity 0.3s ease;
      max-width: 300px;
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => {
        if (document.body.contains(toast)) {
          document.body.removeChild(toast);
        }
      }, 300);
    }, 4000);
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