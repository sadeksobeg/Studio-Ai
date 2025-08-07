// Replace your current DownloadVideoAsync method with this error-handled version

public async Task<byte[]> DownloadVideoAsync(Guid mediaId)
{
    try
    {
        var media = await _mediaRepository.GetAsync(mediaId);
        
        // Check if media has a video file reference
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

        // Convert stream to byte array
        using (var memoryStream = new MemoryStream())
        {
            await stream.CopyToAsync(memoryStream);
            return memoryStream.ToArray();
        }
    }
    catch (AbpException ex) when (ex.Message.Contains("Could not find the requested BLOB"))
    {
        // Handle the specific blob not found error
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

// Alternative: If you want to return the response directly (for HTTP endpoints)
public async Task<IActionResult> DownloadVideoAsync(Guid mediaId)
{
    try
    {
        var media = await _mediaRepository.GetAsync(mediaId);
        
        if (string.IsNullOrEmpty(media.Video))
        {
            return BadRequest("No video file is associated with this media item.");
        }

        bool blobExists = await _blobContainer.ExistsAsync(media.Video);
        if (!blobExists)
        {
            Logger.LogWarning("Video file '{VideoFile}' not found for media {MediaId}", media.Video, mediaId);
            return NotFound($"Video file '{media.Video}' not found in storage.");
        }

        var stream = await _blobContainer.GetAsync(media.Video);
        var fileName = Path.GetFileName(media.Video);
        
        return File(stream, "video/mp4", fileName);
    }
    catch (AbpException ex) when (ex.Message.Contains("Could not find the requested BLOB"))
    {
        Logger.LogWarning(ex, "Blob not found for media {MediaId}", mediaId);
        return NotFound("Video file not found in storage.");
    }
    catch (Exception ex)
    {
        Logger.LogError(ex, "Error downloading video for media {MediaId}", mediaId);
        return StatusCode(500, "Failed to download video. Please try again later.");
    }
}
