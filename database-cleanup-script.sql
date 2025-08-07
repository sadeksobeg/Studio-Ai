-- Database cleanup script for orphaned media records
-- Run this to clean up media records that reference non-existent video files

-- Option 1: Clear video field for records with missing files
-- This keeps the media records but removes the broken video references
UPDATE [dbo].[AppMedias] 
SET [Video] = NULL 
WHERE [Video] IS NOT NULL 
  AND [Video] IN ('test.mp4', 'testd', 'testm', 'sadekfx', 'sadek', 's', 'mn');

-- Option 2: Delete media records that only exist for missing videos
-- Only use this if these records have no other valuable data
-- DELETE FROM [dbo].[AppMedias] 
-- WHERE [Video] IN ('test.mp4', 'testd', 'testm', 'sadekfx', 'sadek', 's', 'mn')
--   AND ([Title] IS NULL OR [Title] = [Video])
--   AND ([Description] IS NULL OR [Description] = '');

-- Check what records will be affected (run this first to see what will change)
SELECT 
    [Id],
    [Title],
    [Description], 
    [Video],
    [CreationTime]
FROM [dbo].[AppMedias] 
WHERE [Video] IS NOT NULL 
  AND [Video] IN ('test.mp4', 'testd', 'testm', 'sadekfx', 'sadek', 's', 'mn');

-- After cleanup, verify the results
SELECT 
    COUNT(*) as TotalMediaRecords,
    COUNT([Video]) as RecordsWithVideo,
    COUNT(*) - COUNT([Video]) as RecordsWithoutVideo
FROM [dbo].[AppMedias];
