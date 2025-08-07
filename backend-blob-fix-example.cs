// Example backend fix for handling missing blob files
// This should be applied to your MediaAppService or similar service

public async Task<byte[]> DownloadVideoAsync(Guid mediaId)
{
    try 
    {
        var media = await _mediaRepository.GetAsync(mediaId);
        
        if (string.IsNullOrEmpty(media.Video))
        {
            throw new UserFriendlyException("No video file associated with this media item.");
        }

        // Check if blob exists before trying to get it
        var blobExists = await _blobContainer.ExistsAsync(media.Video);
        if (!blobExists)
        {
            throw new UserFriendlyException($"Video file '{media.Video}' not found in storage. The file may have been deleted or moved.");
        }

        var stream = await _blobContainer.GetAsync(media.Video);
        using (var memoryStream = new MemoryStream())
        {
            await stream.CopyToAsync(memoryStream);
            return memoryStream.ToArray();
        }
    }
    catch (AbpException ex) when (ex.Message.Contains("Could not find the requested BLOB"))
    {
        // Handle specific blob not found errors
        throw new UserFriendlyException("Video file not found in storage. The file may have been deleted or moved.");
    }
    catch (Exception ex)
    {
        Logger.LogError(ex, "Error downloading video for media {MediaId}", mediaId);
        throw new UserFriendlyException("Failed to download video. Please try again later.");
    }
}

// Alternative: Add a method to check and clean up orphaned media records
public async Task<List<MediaDto>> GetMediaWithValidVideosAsync()
{
    var allMedia = await _mediaRepository.GetListAsync();
    var validMedia = new List<Media>();

    foreach (var media in allMedia)
    {
        if (!string.IsNullOrEmpty(media.Video))
        {
            var blobExists = await _blobContainer.ExistsAsync(media.Video);
            if (blobExists)
            {
                validMedia.Add(media);
            }
            else
            {
                // Log orphaned records
                Logger.LogWarning("Media {MediaId} has missing video file: {VideoFile}", media.Id, media.Video);
                
                // Optionally clear the video field for orphaned records
                media.Video = null;
                await _mediaRepository.UpdateAsync(media);
            }
        }
        else
        {
            // Include media without video files
            validMedia.Add(media);
        }
    }

    return ObjectMapper.Map<List<Media>, List<MediaDto>>(validMedia);
}

// Method to clean up orphaned media records (run as maintenance task)
public async Task CleanupOrphanedMediaAsync()
{
    var allMedia = await _mediaRepository.GetListAsync();
    var orphanedCount = 0;

    foreach (var media in allMedia.Where(m => !string.IsNullOrEmpty(m.Video)))
    {
        var blobExists = await _blobContainer.ExistsAsync(media.Video);
        if (!blobExists)
        {
            Logger.LogInformation("Cleaning up orphaned media record: {MediaId} - {VideoFile}", media.Id, media.Video);
            
            // Option 1: Clear the video field
            media.Video = null;
            await _mediaRepository.UpdateAsync(media);
            
            // Option 2: Delete the entire media record (uncomment if preferred)
            // await _mediaRepository.DeleteAsync(media);
            
            orphanedCount++;
        }
    }

    Logger.LogInformation("Cleaned up {OrphanedCount} orphaned media records", orphanedCount);
}
