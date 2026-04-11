import axios from 'axios';
import fs from 'fs';
import path from 'path';
import FormData from 'form-data';

/**
 * Send a text message via Telegram Bot API
 */
const sendMessage = async (botToken, chatId, text) => {
  try {
    const resp = await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      chat_id: chatId,
      text,
      parse_mode: 'Markdown',
    });
    return resp.data;
  } catch (err) {
    console.error('Telegram send error:', err.response?.data || err.message);
    // Retry without Markdown if parsing fails
    const resp = await axios.post(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      chat_id: chatId,
      text,
    });
    return resp.data;
  }
};

/**
 * Send a file via Telegram Bot API
 */
const sendMedia = async (botToken, chatId, mediaUrl, caption, type = 'photo') => {
  try {
    const methodMap = {
      image: 'sendPhoto',
      video: 'sendVideo',
      audio: 'sendVoice', // Telegram voice messages
      file: 'sendDocument',
    };

    const method = methodMap[type] || 'sendDocument';
    const field = type === 'image' ? 'photo' : 
                  type === 'video' ? 'video' :
                  type === 'audio' ? 'voice' : 'document';

    // If mediaUrl is a local path, we need to upload it.
    // Assuming mediaUrl is relative to project root or is an absolute local path.
    const absolutePath = path.isAbsolute(mediaUrl) ? mediaUrl : path.resolve(process.cwd(), mediaUrl.replace(/^\//, ''));
    
    if (fs.existsSync(absolutePath)) {
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append(field, fs.createReadStream(absolutePath));
      if (caption) form.append('caption', caption);
      if (type === 'image' || type === 'video') form.append('parse_mode', 'Markdown');

      const resp = await axios.post(`https://api.telegram.org/bot${botToken}/${method}`, form, {
        headers: {
          ...form.getHeaders(),
        },
      });
      return resp.data;
    } else {
      // If it's a URL (remote), Telegram can sometimes handle it directly
      const resp = await axios.post(`https://api.telegram.org/bot${botToken}/${method}`, {
        chat_id: chatId,
        [field]: mediaUrl,
        caption,
        parse_mode: 'Markdown',
      });
      return resp.data;
    }
  } catch (err) {
    console.error(`Telegram send ${type} error:`, err.response?.data || err.message);
    throw err;
  }
};

/**
 * Download a file from Telegram
 */
const downloadFile = async (botToken, fileId, destFolder) => {
  try {
    // 1. Get file path from Telegram
    const fileResp = await axios.get(`https://api.telegram.org/bot${botToken}/getFile`, {
      params: { file_id: fileId },
    });

    if (!fileResp.data.ok) throw new Error('Failed to get file info from Telegram');
    const filePath = fileResp.data.result.file_path;
    const downloadUrl = `https://api.telegram.org/file/bot${botToken}/${filePath}`;

    // 2. Download the file
    const response = await axios({
      method: 'GET',
      url: downloadUrl,
      responseType: 'stream',
    });

    // 3. Save to local storage
    const ext = path.extname(filePath);
    const fileName = `${Date.now()}-${fileId.substring(0, 8)}${ext}`;
    const fullFolder = path.resolve(process.cwd(), destFolder);
    
    if (!fs.existsSync(fullFolder)) {
      fs.mkdirSync(fullFolder, { recursive: true });
    }

    const localPath = path.join(fullFolder, fileName);
    const writer = fs.createWriteStream(localPath);

    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on('finish', () => resolve({
        fileName: path.basename(filePath),
        localPath: localPath,
        relativeUrl: `/${destFolder.replace(/\\/g, '/')}${fileName}`,
        mimeType: response.headers['content-type'],
        fileSize: parseInt(response.headers['content-length'] || 0, 10),
      }));
      writer.on('error', reject);
    });
  } catch (err) {
    console.error('Telegram download error:', err.response?.data || err.message);
    throw err;
  }
};

export default {
  sendMessage,
  sendMedia,
  downloadFile,
};
