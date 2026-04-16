using System.IO;
using System.Linq;
using Microsoft.AspNetCore.Mvc;

namespace TestProject.Controllers {
    [ApiController]
    [Route("api/[controller]")]
    public class FilesController : ControllerBase {
        private const string FolderEnvVar = "FILES_FOLDER_PATH";

        [HttpGet]
        public IActionResult Get([FromQuery] string? search = null) {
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
                var normalizedSearch = string.IsNullOrWhiteSpace(search) ? null : search.Trim();
                var itemsQuery = Directory.EnumerateFileSystemEntries(path)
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

                return Ok(new {
                    path,
                    search = normalizedSearch,
                    count = items.Count,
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
