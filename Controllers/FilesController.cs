using System.IO;
using System.Linq;
using Microsoft.AspNetCore.Mvc;

namespace TestProject.Controllers {
    [ApiController]
    [Route("api/[controller]")]
    public class FilesController : ControllerBase {
        private const string FolderEnvVar = "FILES_FOLDER_PATH";

        [HttpGet]
        public IActionResult Get([FromQuery] string? search = null, [FromQuery] string? folderPath = null) {
            var path = Environment.GetEnvironmentVariable(FolderEnvVar);

            if (string.IsNullOrWhiteSpace(path)) {
                return BadRequest(new {
                    error = $"Environment variable '{FolderEnvVar}' is not set."
                });
            }

            if (!Directory.Exists(path)) {
                return NotFound(new {
                    error = "Configured folder does not exist.",
                    path
                });
            }

            try {
                var configuredFullPath = Path.GetFullPath(path);
                var requestedFolderPath = string.IsNullOrWhiteSpace(folderPath)
                    ? configuredFullPath
                    : Path.GetFullPath(folderPath);
                var allowedPrefix = configuredFullPath.EndsWith(Path.DirectorySeparatorChar)
                    ? configuredFullPath
                    : configuredFullPath + Path.DirectorySeparatorChar;

                var isRootFolder = string.Equals(requestedFolderPath, configuredFullPath, StringComparison.OrdinalIgnoreCase);
                if (!isRootFolder && !requestedFolderPath.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)) {
                    return BadRequest(new {
                        error = "Requested folder is outside the configured folder."
                    });
                }

                if (!Directory.Exists(requestedFolderPath)) {
                    return NotFound(new {
                        error = "Requested folder does not exist.",
                        folderPath = requestedFolderPath
                    });
                }
                var normalizedSearch = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
                var itemsQuery = Directory.EnumerateFileSystemEntries(requestedFolderPath)
                    .Select(entryPath => {
                        var isDirectory = Directory.Exists(entryPath);
                        return new {
                        name = Path.GetFileName(entryPath),
                        fullPath = entryPath,
                        type = isDirectory ? "folder" : "file",
                        size = isDirectory ? (long?)null : new FileInfo(entryPath).Length
                    };
                    });

                if (!string.IsNullOrWhiteSpace(normalizedSearch)) {
                    itemsQuery = itemsQuery.Where(item =>
                        item.name.Contains(normalizedSearch, StringComparison.OrdinalIgnoreCase) ||
                        item.fullPath.Contains(normalizedSearch, StringComparison.OrdinalIgnoreCase));
                }

                var items = itemsQuery
                    .OrderBy(x => x.type)
                    .ThenBy(x => x.name)
                    .ToList();
                var folderCount = items.Count(item => item.type == "folder");
                var fileCount = items.Count - folderCount;
                var parentDirectory = Directory.GetParent(requestedFolderPath)?.FullName;
                var parentPath = parentDirectory is null
                    ? null
                    : string.Equals(parentDirectory, configuredFullPath, StringComparison.OrdinalIgnoreCase)
                        ? configuredFullPath
                        : parentDirectory.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)
                            ? parentDirectory
                            : null;

                return Ok(new {
                    path = requestedFolderPath,
                    rootPath = configuredFullPath,
                    parentPath = isRootFolder ? null : parentPath,
                    search = normalizedSearch,
                    count = items.Count,
                    folderCount,
                    fileCount,
                    items
                });
            }
            catch (Exception ex) {
                return StatusCode(500, new {
                    error = "Unable to read configured folder.",
                    details = ex.Message
                });
            }
        }
        [HttpPost("upload")]
        public async Task<IActionResult> Upload([FromForm] IFormFile? file, [FromQuery] string? folderPath = null) {
            var path = Environment.GetEnvironmentVariable(FolderEnvVar);

            if (string.IsNullOrWhiteSpace(path)) {
                return BadRequest(new {
                    error = $"Environment variable '{FolderEnvVar}' is not set."
                });
            }

            if (!Directory.Exists(path)) {
                return NotFound(new {
                    error = "Configured folder does not exist.",
                    path
                });
            }

            if (file is null || file.Length <= 0) {
                return BadRequest(new {
                    error = "A non-empty file is required."
                });
            }

            try {
                var configuredFullPath = Path.GetFullPath(path);
                var targetFolderPath = string.IsNullOrWhiteSpace(folderPath)
                    ? configuredFullPath
                    : Path.GetFullPath(folderPath);
                var allowedPrefix = configuredFullPath.EndsWith(Path.DirectorySeparatorChar)
                    ? configuredFullPath
                    : configuredFullPath + Path.DirectorySeparatorChar;

                var isRootFolder = string.Equals(targetFolderPath, configuredFullPath, StringComparison.OrdinalIgnoreCase);
                if (!isRootFolder && !targetFolderPath.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)) {
                    return BadRequest(new {
                        error = "Target folder is outside the configured folder."
                    });
                }

                if (!Directory.Exists(targetFolderPath)) {
                    return NotFound(new {
                        error = "Target folder does not exist.",
                        folderPath = targetFolderPath
                    });
                }

                var safeFileName = Path.GetFileName(file.FileName ?? string.Empty);
                if (string.IsNullOrWhiteSpace(safeFileName)) {
                    return BadRequest(new {
                        error = "Uploaded file name is invalid."
                    });
                }

                var destinationPath = Path.Combine(targetFolderPath, safeFileName);
                if (System.IO.File.Exists(destinationPath)) {
                    return Conflict(new {
                        error = "A file with the same name already exists in this folder.",
                        fileName = safeFileName
                    });
                }

                await using var stream = new FileStream(destinationPath, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                await file.CopyToAsync(stream);

                return Ok(new {
                    message = "File uploaded successfully.",
                    fileName = safeFileName,
                    fullPath = destinationPath,
                    folderPath = targetFolderPath,
                    size = file.Length
                });
            }
            catch (Exception ex) {
                return StatusCode(500, new {
                    error = "Unable to upload file.",
                    details = ex.Message
                });
            }
        }
        [HttpPost("create-folder")]
        public IActionResult CreateFolder([FromQuery] string folderName, [FromQuery] string? folderPath = null) {
            var path = Environment.GetEnvironmentVariable(FolderEnvVar);

            if (string.IsNullOrWhiteSpace(path)) {
                return BadRequest(new {
                    error = $"Environment variable '{FolderEnvVar}' is not set."
                });
            }

            if (!Directory.Exists(path)) {
                return NotFound(new {
                    error = "Configured folder does not exist.",
                    path
                });
            }

            var normalizedFolderName = folderName?.Trim();
            if (string.IsNullOrWhiteSpace(normalizedFolderName)) {
                return BadRequest(new {
                    error = "Folder name is required."
                });
            }

            if (normalizedFolderName.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                normalizedFolderName.Contains(Path.DirectorySeparatorChar) ||
                normalizedFolderName.Contains(Path.AltDirectorySeparatorChar)) {
                return BadRequest(new {
                    error = "Folder name contains invalid characters."
                });
            }

            try {
                var configuredFullPath = Path.GetFullPath(path);
                var targetParentPath = string.IsNullOrWhiteSpace(folderPath)
                    ? configuredFullPath
                    : Path.GetFullPath(folderPath);
                var allowedPrefix = configuredFullPath.EndsWith(Path.DirectorySeparatorChar)
                    ? configuredFullPath
                    : configuredFullPath + Path.DirectorySeparatorChar;

                var isRootFolder = string.Equals(targetParentPath, configuredFullPath, StringComparison.OrdinalIgnoreCase);
                if (!isRootFolder && !targetParentPath.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)) {
                    return BadRequest(new {
                        error = "Target folder is outside the configured folder."
                    });
                }

                if (!Directory.Exists(targetParentPath)) {
                    return NotFound(new {
                        error = "Target folder does not exist.",
                        folderPath = targetParentPath
                    });
                }

                var newFolderPath = Path.Combine(targetParentPath, normalizedFolderName);
                if (Directory.Exists(newFolderPath) || System.IO.File.Exists(newFolderPath)) {
                    return Conflict(new {
                        error = "A file or folder with the same name already exists.",
                        folderName = normalizedFolderName
                    });
                }

                Directory.CreateDirectory(newFolderPath);
                return Ok(new {
                    message = "Folder created successfully.",
                    folderName = normalizedFolderName,
                    folderPath = newFolderPath,
                    parentPath = targetParentPath
                });
            }
            catch (Exception ex) {
                return StatusCode(500, new {
                    error = "Unable to create folder.",
                    details = ex.Message
                });
            }
        }

        [HttpGet("details")]
        public IActionResult Details([FromQuery] string fullPath) {
            var configuredPath = Environment.GetEnvironmentVariable(FolderEnvVar);

            if (string.IsNullOrWhiteSpace(configuredPath)) {
                return BadRequest(new {
                    error = $"Environment variable '{FolderEnvVar}' is not set."
                });
            }

            if (!Directory.Exists(configuredPath)) {
                return NotFound(new {
                    error = "Configured folder does not exist.",
                    path = configuredPath
                });
            }

            if (string.IsNullOrWhiteSpace(fullPath)) {
                return BadRequest(new {
                    error = "Query parameter 'fullPath' is required."
                });
            }

            try {
                var configuredFullPath = Path.GetFullPath(configuredPath);
                var requestedFullPath = Path.GetFullPath(fullPath);
                var allowedPrefix = configuredFullPath.EndsWith(Path.DirectorySeparatorChar)
                    ? configuredFullPath
                    : configuredFullPath + Path.DirectorySeparatorChar;

                if (!requestedFullPath.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)) {
                    return BadRequest(new {
                        error = "Requested file is outside the configured folder."
                    });
                }

                if (Directory.Exists(requestedFullPath)) {
                    return BadRequest(new {
                        error = "Requested path is a folder. File path is required.",
                        fullPath = requestedFullPath
                    });
                }

                if (!System.IO.File.Exists(requestedFullPath)) {
                    return NotFound(new {
                        error = "File not found.",
                        fullPath = requestedFullPath
                    });
                }

                var fileInfo = new FileInfo(requestedFullPath);
                return Ok(new {
                    configuredPath = configuredFullPath,
                    name = fileInfo.Name,
                    fullPath = requestedFullPath,
                    extension = fileInfo.Extension,
                    size = fileInfo.Length,
                    createdUtc = fileInfo.CreationTimeUtc,
                    lastModifiedUtc = fileInfo.LastWriteTimeUtc
                });
            }
            catch (Exception ex) {
                return StatusCode(500, new {
                    error = "Unable to read file details.",
                    details = ex.Message
                });
            }
        }
        [HttpGet("download")]
        public IActionResult Download([FromQuery] string fullPath) {
            var configuredPath = Environment.GetEnvironmentVariable(FolderEnvVar);

            if (string.IsNullOrWhiteSpace(configuredPath)) {
                return BadRequest(new {
                    error = $"Environment variable '{FolderEnvVar}' is not set."
                });
            }

            if (!Directory.Exists(configuredPath)) {
                return NotFound(new {
                    error = "Configured folder does not exist.",
                    path = configuredPath
                });
            }

            if (string.IsNullOrWhiteSpace(fullPath)) {
                return BadRequest(new {
                    error = "Query parameter 'fullPath' is required."
                });
            }

            try {
                var configuredFullPath = Path.GetFullPath(configuredPath);
                var requestedFullPath = Path.GetFullPath(fullPath);
                var allowedPrefix = configuredFullPath.EndsWith(Path.DirectorySeparatorChar)
                    ? configuredFullPath
                    : configuredFullPath + Path.DirectorySeparatorChar;

                if (!requestedFullPath.StartsWith(allowedPrefix, StringComparison.OrdinalIgnoreCase)) {
                    return BadRequest(new {
                        error = "Requested file is outside the configured folder."
                    });
                }

                if (!System.IO.File.Exists(requestedFullPath)) {
                    return NotFound(new {
                        error = "File not found.",
                        fullPath = requestedFullPath
                    });
                }

                var fileName = Path.GetFileName(requestedFullPath);
                return PhysicalFile(requestedFullPath, "application/octet-stream", fileName);
            }
            catch (Exception ex) {
                return StatusCode(500, new {
                    error = "Unable to download file.",
                    details = ex.Message
                });
            }
        }
    }
}
