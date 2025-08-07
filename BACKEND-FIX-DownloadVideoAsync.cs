// REPLACE your current DownloadVideoAsync method with this fixed version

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

        // ✅ Check if the blob exists BEFORE trying to get it
        bool blobExists = await _blobContainer.ExistsAsync(media.Video);
        if (!blobExists)
        {
            // Log the missing file for debugging
            Logger.LogWarning("Video file '{VideoFile}' not found in blob storage for media {MediaId}", 
                media.Video, mediaId);
            
            throw new UserFriendlyException($"Video file '{media.Video}' not found in storage. The file may have been deleted or moved.");
        }

        // Get the blob stream (only if it exists)
        var stream = await _blobContainer.GetAsync(media.Video);
        var fileName = Path.GetFileName(media.Video);

        return new RemoteStreamContent(stream, fileName, "video/mp4");
    }
    catch (AbpException ex) when (ex.Message.Contains("Could not find the requested BLOB"))
    {
        // ✅ Handle the specific blob not found error you're seeing in the debugger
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
