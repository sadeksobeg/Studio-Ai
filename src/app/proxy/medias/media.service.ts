import type { CreateUpdateMediaDto, MediaDto } from './models';
import { RestService, Rest } from '@abp/ng.core';
import { Observable, throwError, of } from 'rxjs';
import { delay, tap, catchError } from 'rxjs/operators';
import type { PagedAndSortedResultRequestDto, PagedResultDto } from '@abp/ng.core';
import { Injectable } from '@angular/core';
import type { IFormFile } from '../microsoft/asp-net-core/http/models';

@Injectable({
  providedIn: 'root',
})
export class MediaService {
  apiName = 'Default';
  

  create = (input: CreateUpdateMediaDto, config?: Partial<Rest.Config>) =>
    this.restService.request<any, MediaDto>({
      method: 'POST',
      url: '/api/app/media',
      body: input,
    },
    { apiName: this.apiName,...config });
  

  delete = (id: string, config?: Partial<Rest.Config>) =>
    this.restService.request<any, void>({
      method: 'DELETE',
      url: `/api/app/media/${id}`,
    },
    { apiName: this.apiName,...config });
  

  downloadVideo = (mediaId: string, config?: Partial<Rest.Config>): Observable<Blob> => {
    console.log(`Attempting to download video for media ${mediaId}`);

    return this.restService.request<any, Blob>({
      method: 'POST',
      url: `/api/app/media/download-video/${mediaId}`,
      responseType: 'blob'
    }, { apiName: this.apiName, ...config }).pipe(
      tap((blob: Blob) => {
        console.log(`Video downloaded successfully for media ${mediaId}, size: ${blob.size} bytes`);
      }),
      catchError((error) => {
        console.error(`Failed to download video for media ${mediaId}:`, error);

        // Create a user-friendly error message
        let errorMessage = 'Failed to load video';
        if (error.status === 404) {
          errorMessage = 'Video file not found on server';
        } else if (error.status === 500) {
          errorMessage = 'Server error while loading video';
        } else if (error.message?.includes('blob storage')) {
          errorMessage = 'Video file not available in storage';
        }

        const enhancedError = new Error(errorMessage);
        (enhancedError as any).status = error.status || 500;
        (enhancedError as any).originalError = error;

        return throwError(enhancedError);
      })
    );
  };
  

  get = (id: string, config?: Partial<Rest.Config>) =>
    this.restService.request<any, MediaDto>({
      method: 'GET',
      url: `/api/app/media/${id}`,
    },
    { apiName: this.apiName,...config });
  

  getList = (input: PagedAndSortedResultRequestDto, config?: Partial<Rest.Config>): Observable<PagedResultDto<MediaDto>> => {
    return this.restService.request<any, PagedResultDto<MediaDto>>({
      method: 'GET',
      url: '/api/app/media',
      params: { sorting: input.sorting, skipCount: input.skipCount, maxResultCount: input.maxResultCount },
    },
    { apiName: this.apiName,...config }).pipe(
      catchError((error) => {
        // Completely silent error handling to prevent any error dialogs or notifications
        // This ensures the studio works seamlessly with sample data when backend is unavailable

        // Return empty result instead of letting error bubble up to ABP global handler
        const emptyResult: PagedResultDto<MediaDto> = {
          items: [],
          totalCount: 0
        };

        // Use of() operator for cleaner Observable creation
        return of(emptyResult);
      })
    );
  };
  

  getProjectMedias = (projectId: string, config?: Partial<Rest.Config>) =>
    this.restService.request<any, MediaDto[]>({
      method: 'GET',
      url: `/api/app/media/project-medias/${projectId}`,
    },
    { apiName: this.apiName,...config });
  

  update = (id: string, input: CreateUpdateMediaDto, config?: Partial<Rest.Config>) =>
    this.restService.request<any, MediaDto>({
      method: 'PUT',
      url: `/api/app/media/${id}`,
      body: input,
    },
    { apiName: this.apiName,...config });
  

  uploadVideo = (mediaId: string, video: FormData, config?: Partial<Rest.Config>) =>
    this.restService.request<any, MediaDto>({
      method: 'POST',
      url: `/api/app/media/upload-video/${mediaId}`,
      body: video,
    },
    { apiName: this.apiName,...config });

  constructor(private restService: RestService) {}
}
