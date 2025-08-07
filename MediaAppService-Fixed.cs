using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using Microsoft.AspNetCore.Http;
using Volo.Abp;
using Volo.Abp.Application.Dtos;
using Volo.Abp.Application.Services;
using Volo.Abp.BlobStoring;
using Volo.Abp.Content;
using Volo.Abp.Domain.Repositories;
using Volo.Abp.Users;
using Volo.Abp.Http; 

namespace MediaManagement.Medias
{
    public class MediaAppService : CrudAppService<
            Media, MediaDto, Guid, PagedAndSortedResultRequestDto, CreateUpdateMediaDto>,
        IMediaAppService
    {
        private readonly IRepository<Media, Guid> _repository;
        private readonly IHostEnvironment _environment;
        private readonly ICurrentUser _currentUser;
        private readonly IBlobContainer _blobContainer;
        
        public MediaAppService(IRepository<Media, Guid> repository, IHostEnvironment environment, ICurrentUser currentUser, IBlobContainer blobContainer)
            : base(repository)
        {
            _repository = repository;
            _environment = environment;
            _currentUser = currentUser;
            _blobContainer = blobContainer;
        }

        public async Task<List<MediaDto>> GetProjectMediasAsync(Guid projectId)
        {
            var medias = await _repository.GetListAsync(m => m.ProjectId == projectId);
            return ObjectMapper.Map<List<Media>, List<MediaDto>>(medias);
        }

        public async Task<MediaDto> UploadVideoAsync(Guid mediaId, IFormFile video)
        {
            var media = await _repository.FindAsync(mediaId);
            if (media == null)
                throw new UserFriendlyException("Media not found.");

            if (video == null || video.Length == 0)
                throw new UserFriendlyException("A video file must be provided.");

            var blobName = $"{Guid.NewGuid()}_{video.FileName}";
            await _blobContainer.SaveAsync(blobName, video.OpenReadStream(), overrideExisting: true);

            media.Video = blobName;
            await _repository.UpdateAsync(media);

            return ObjectMapper.Map<Media, MediaDto>(media);
        }

        // FIXED VERSION - This replaces your current DownloadVideoAsync method
        public async Task<IRemoteStreamContent> DownloadVideoAsync(Guid mediaId)
        {
            try
            {
                var media = await _repository.GetAsync(mediaId);
                if (media == null)
                {
                    throw new UserFriendlyException("Media not found.");
                }

                if (string.IsNullOrEmpty(media.Video))
                {
                    throw new UserFriendlyException("No video file is associated with this media item.");
                }

                // Check if the blob exists before trying to get it
                bool blobExists = await _blobContainer.ExistsAsync(media.Video);
                if (!blobExists)
                {
                    // Log the missing file for debugging
                    Logger.LogWarning("Video file '{VideoFile}' not found in blob storage for media {MediaId}", 
                        media.Video, mediaId);
                    
                    throw new UserFriendlyException($"Video file '{media.Video}' not found in storage. The file may have been deleted or moved.");
                }

                // Get the blob stream
                var stream = await _blobContainer.GetAsync(media.Video);
                var fileName = Path.GetFileName(media.Video);

                return new RemoteStreamContent(stream, fileName, "video/mp4");
            }
            catch (AbpException ex) when (ex.Message.Contains("Could not find the requested BLOB"))
            {
                // Handle the specific blob not found error that you're seeing in the debugger
                Logger.LogWarning(ex, "Blob not found for media {MediaId}", mediaId);
                throw new UserFriendlyException("Video file not found in storage. The file may have been deleted or moved.");
            }
            catch (UserFriendlyException)
            {
                // Re-throw user-friendly exceptions as-is
                throw;
            }
            catch (Exception ex)
            {
                // Handle any other unexpected errors
                Logger.LogError(ex, "Unexpected error downloading video for media {MediaId}", mediaId);
                throw new UserFriendlyException("Failed to download video. Please try again later.");
            }
        }

        // OPTIONAL: Add this method to clean up orphaned media records
        public async Task<int> CleanupOrphanedMediaAsync()
        {
            var allMedia = await _repository.GetListAsync();
            var orphanedCount = 0;

            foreach (var media in allMedia.Where(m => !string.IsNullOrEmpty(m.Video)))
            {
                try
                {
                    bool blobExists = await _blobContainer.ExistsAsync(media.Video);
                    if (!blobExists)
                    {
                        Logger.LogInformation("Cleaning up orphaned media record: {MediaId} - {VideoFile}", 
                            media.Id, media.Video);
                        
                        // Clear the video field for orphaned records
                        media.Video = null;
                        await _repository.UpdateAsync(media);
                        
                        orphanedCount++;
                    }
                }
                catch (Exception ex)
                {
                    Logger.LogWarning(ex, "Error checking blob existence for media {MediaId}", media.Id);
                }
            }

            Logger.LogInformation("Cleaned up {OrphanedCount} orphaned media records", orphanedCount);
            return orphanedCount;
        }

        // OPTIONAL: Add this method to get only media with valid videos
        public async Task<PagedResultDto<MediaDto>> GetListWithValidVideosAsync(PagedAndSortedResultRequestDto input)
        {
            var query = await _repository.GetQueryableAsync();
            var totalCount = query.Count();

            var medias = query
                .OrderBy(input.Sorting ?? "CreationTime desc")
                .Skip(input.SkipCount)
                .Take(input.MaxResultCount)
                .ToList();

            // Filter out media with missing video files
            var validMedias = new List<Media>();
            foreach (var media in medias)
            {
                if (string.IsNullOrEmpty(media.Video))
                {
                    // Include media without video files
                    validMedias.Add(media);
                }
                else
                {
                    try
                    {
                        bool blobExists = await _blobContainer.ExistsAsync(media.Video);
                        if (blobExists)
                        {
                            validMedias.Add(media);
                        }
                        else
                        {
                            Logger.LogWarning("Media {MediaId} has missing video file: {VideoFile}", 
                                media.Id, media.Video);
                        }
                    }
                    catch (Exception ex)
                    {
                        Logger.LogWarning(ex, "Error checking video file for media {MediaId}", media.Id);
                        // Include in results but log the issue
                        validMedias.Add(media);
                    }
                }
            }

            return new PagedResultDto<MediaDto>(
                totalCount,
                ObjectMapper.Map<List<Media>, List<MediaDto>>(validMedias)
            );
        }
    }
}
