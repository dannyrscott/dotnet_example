# TestProject

Simple ASP.NET Core file browser API + frontend UI.

## Requirements
- .NET SDK (matching project target)
- `make` (optional, for `make run`)

## Running the app

### Option 1: Makefile
```bash path=null start=null
make run
```
This runs:
```bash path=null start=null
FILES_FOLDER_PATH=./files dotnet run --project TestProject.csproj
```

### Option 2: Direct `dotnet run`
```bash path=null start=null
FILES_FOLDER_PATH=./files dotnet run --project TestProject.csproj
```

The app serves:
- UI: `/`
- API: `/api/files/*`

## API routes

### `GET /test`
Basic test endpoint.

Response:
- Plain string: `"API Response"`

### `GET /api/files`
List files/folders in the configured root or a specific subfolder.

Query params:
- `search` (optional): case-insensitive filter on name/fullPath
- `folderPath` (optional): absolute folder path to list (must be inside configured root)

Success response includes:
- `path`: current listed folder
- `rootPath`: configured root folder
- `parentPath`: parent folder (or `null` at root)
- `search`
- `count`
- `folderCount`
- `fileCount`
- `items[]`:
  - `name`
  - `fullPath`
  - `type` (`folder` or `file`)
  - `size` (null for folders)

### `GET /api/files/details`
Get metadata for a single file.

Query params:
- `fullPath` (required): absolute file path (must be inside configured root)

Success response:
- `configuredPath`
- `name`
- `fullPath`
- `extension`
- `size`
- `createdUtc`
- `lastModifiedUtc`

### `GET /api/files/download`
Download a file.

Query params:
- `fullPath` (required): absolute file path (must be inside configured root)

Response:
- Binary file stream (`application/octet-stream`)

### `POST /api/files/upload`
Upload one file into the current folder/root.

Query params:
- `folderPath` (optional): destination folder path (must be inside configured root)

Form data:
- `file` (required): multipart file

Notes:
- Rejects empty files
- Rejects duplicate file names in destination folder

### `POST /api/files/create-folder`
Create a folder inside the current folder/root.

Query params:
- `folderName` (required): name of folder to create
- `folderPath` (optional): parent folder path (must be inside configured root)

Notes:
- Rejects invalid folder names
- Rejects duplicates (existing file/folder with same name)
