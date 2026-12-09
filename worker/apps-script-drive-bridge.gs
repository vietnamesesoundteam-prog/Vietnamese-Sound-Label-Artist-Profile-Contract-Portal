// Dán toàn bộ đoạn mã này vào Google Apps Script (https://script.google.com)
// bằng chính tài khoản quản trị sở hữu hai thư mục Google Drive (vietnamesesoundteam@gmail.com).
// Deploy -> New deployment -> Web app -> Execute as: Me | Who has access: Anyone.

var IMAGE_FOLDER_ID = '1RgaapuxVWiZ7aTJLEGNtefvARgTIE02H';
var CONTRACT_FOLDER_ID = '17g_lVU4cTApZpPSeaJjDE6HC0ifBQsek';

// Tuỳ chọn: Đặt secret khớp với biến DRIVE_BRIDGE_SECRET trên Cloudflare Worker (hoặc bỏ trống nếu không dùng).
var BRIDGE_SECRET = '';

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (BRIDGE_SECRET && payload.secret !== BRIDGE_SECRET) {
      return jsonOut({ ok: false, error: 'Unauthorized' });
    }

    if (payload.action === 'ping') {
      return jsonOut({
        ok: true,
        imageFolder: DriveApp.getFolderById(IMAGE_FOLDER_ID).getName(),
        contractFolder: DriveApp.getFolderById(CONTRACT_FOLDER_ID).getName(),
      });
    }

    var token = ScriptApp.getOAuthToken();

    if (payload.action === 'initImage') {
      var mimeType = payload.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      var res = UrlFetchApp.fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name',
        {
          method: 'post',
          contentType: 'application/json; charset=UTF-8',
          headers: {
            Authorization: 'Bearer ' + token,
            'X-Upload-Content-Type': mimeType,
            'X-Upload-Content-Length': String(Number(payload.fileSize || 0)),
          },
          payload: JSON.stringify({
            name: String(payload.fileName || 'artist-image.jpg').slice(0, 120),
            parents: [IMAGE_FOLDER_ID],
          }),
          muteHttpExceptions: true,
        }
      );

      var code = res.getResponseCode();
      var headers = res.getHeaders();
      var location = headers.Location || headers.location || '';
      if (code >= 200 && code < 400 && location) {
        return jsonOut({ ok: true, sessionUri: location });
      }
      return jsonOut({
        ok: false,
        error: 'Drive init failed (' + code + '): ' + res.getContentText().slice(0, 300),
      });
    }

    if (payload.action === 'saveContractDoc') {
      var fileName = String(payload.fileName || 'HopDong-VSL').slice(0, 140);
      var fullHtml = String(payload.fullHtml || '');
      var boundary = 'vsl_gas_' + Utilities.getUuid().replace(/-/g, '');
      var metadata = JSON.stringify({
        name: fileName,
        parents: [CONTRACT_FOLDER_ID],
        mimeType: 'application/vnd.google-apps.document',
      });

      var body =
        '--' +
        boundary +
        '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
        metadata +
        '\r\n--' +
        boundary +
        '\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n' +
        fullHtml +
        '\r\n--' +
        boundary +
        '--';

      var docRes = UrlFetchApp.fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name',
        {
          method: 'post',
          contentType: 'multipart/related; boundary=' + boundary,
          headers: {
            Authorization: 'Bearer ' + token,
          },
          payload: body,
          muteHttpExceptions: true,
        }
      );

      var docCode = docRes.getResponseCode();
      if (docCode >= 200 && docCode < 300) {
        var parsed = JSON.parse(docRes.getContentText() || '{}');
        return jsonOut({ ok: true, id: parsed.id || '', name: parsed.name || fileName });
      }
      return jsonOut({
        ok: false,
        error: 'Drive Doc upload failed (' + docCode + '): ' + docRes.getContentText().slice(0, 300),
      });
    }

    return jsonOut({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
