
export const AVAILABLE_VOICES = [
  { name: 'Puck', gender: 'Male' },
  { name: 'Charon', gender: 'Male' },
  { name: 'Kore', gender: 'Female' },
  { name: 'Fenrir', gender: 'Male' },
  { name: 'Zephyr', gender: 'Female' },
  { name: 'Aoede', gender: 'Female' },
];

export const VOICE_STYLES = [
  { value: '', label: 'Default', labelZh: '默认' },
  { value: 'Happy', label: 'Happy', labelZh: '开心' },
  { value: 'Sad', label: 'Sad', labelZh: '悲伤' },
  { value: 'Excited', label: 'Excited', labelZh: '兴奋' },
  { value: 'Serious', label: 'Serious', labelZh: '严肃' },
  { value: 'Angry', label: 'Angry', labelZh: '愤怒' },
  { value: 'Whispering', label: 'Whispering', labelZh: '耳语' },
  { value: 'Friendly', label: 'Friendly', labelZh: '友好' },
  { value: 'Terrified', label: 'Terrified', labelZh: '恐惧' },
  { value: 'Professional', label: 'Professional', labelZh: '专业' },
];

export const MOCK_SCRIPT = `Narrator: Welcome to Subloft Studio.
Alice: Have you seen this new tool by Rabo?
Bob: Yes, the editing features are professional grade.
Alice: I can even export my projects and backup my data.
Narrator: And thus, their creative journey begins.`;

export const STOCK_MUSIC = [
  { name: 'Lo-Fi Chill', url: 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/WFMU/Broke_For_Free/Directionless_EP/Broke_For_Free_-_01_-_Night_Owl.mp3' },
  { name: 'Upbeat Pop', url: 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/no_curator/Tours/Enthusiast/Tours_-_01_-_Enthusiast.mp3' },
  { name: 'Cinematic', url: 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/ccCommunity/Kai_Engel/Satin_2015/Kai_Engel_-_04_-_Sentinel.mp3' },
  { name: 'Ambient', url: 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/Ziklibrenbib/Komiku/Captain_Glouglou/Komiku_-_05_-_Skate.mp3' }
];

export const BROLL_COLORS = [
  '#EF4444', '#F97316', '#F59E0B', '#10B981', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899'
];

export function getRandomColor() {
  return BROLL_COLORS[Math.floor(Math.random() * BROLL_COLORS.length)];
}

export const CLONE_SAMPLE_TEXT = {
  en: "The quick brown fox jumps over the lazy dog. Voice cloning allows me to create content efficiently.",
  zh: "敏捷的棕色狐狸跳过了懒狗。声音克隆技术让我能够更高效地创作内容，记录美好生活。"
};

export const MOTION_TYPES = [
  { value: 'none', label: 'None' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide_left', label: 'Slide Left (Enter Right)' },
  { value: 'slide_right', label: 'Slide Right (Enter Left)' },
  { value: 'slide_up', label: 'Slide Up' },
  { value: 'slide_down', label: 'Slide Down' },
  { value: 'zoom_in', label: 'Zoom In' },
  { value: 'zoom_out', label: 'Zoom Out' },
  { value: 'pop', label: 'Pop' },
];

export const EFFECT_TYPES = [
  { value: 'none', label: 'None' },
  { value: 'ken_burns', label: 'Ken Burns (Slow Zoom)' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'float', label: 'Float' },
  { value: 'shake', label: 'Shake' },
];

// Expanded Stock Assets for better AI Matching and User Choice
export const STOCK_ASSETS = {
  images: [
    // City & Urban
    { label: 'City Sunset', url: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['city', 'urban', 'skyline', 'sunset', 'evening'] },
    { label: 'Modern Building', url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['building', 'architecture', 'glass', 'modern', 'city'] },
    { label: 'Busy Street', url: 'https://images.unsplash.com/photo-1517316986874-7a1347071f05?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['street', 'crowd', 'people', 'busy', 'urban'] },
    
    // Business & Tech
    { label: 'Tech Office Business', url: 'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['office', 'business', 'work', 'tech', 'corporate'] },
    { label: 'Meeting Team Work', url: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['meeting', 'people', 'team', 'work', 'collaboration'] },
    { label: 'Coding Laptop', url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['code', 'laptop', 'tech', 'developer', 'screen'] },
    { label: 'Handshake Deal', url: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['handshake', 'deal', 'business', 'partnership', 'agreement'] },
    { label: 'Future AI Technology', url: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['ai', 'future', 'robot', 'technology', 'cyber'] },

    // Nature
    { label: 'Nature Calm Forest', url: 'https://images.unsplash.com/photo-1501854140884-074bf6f2816d?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['nature', 'forest', 'trees', 'calm', 'green'] },
    { label: 'Mountain View', url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['mountain', 'view', 'landscape', 'hike', 'nature'] },
    { label: 'Beach Relax', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['beach', 'ocean', 'sand', 'summer', 'relax'] },

    // Lifestyle & Abstract
    { label: 'Abstract Art Creative', url: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['abstract', 'art', 'creative', 'paint', 'colorful'] },
    { label: 'Coffee Relax', url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['coffee', 'cafe', 'relax', 'drink', 'morning'] },
    { label: 'Travel Adventure', url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['travel', 'adventure', 'road', 'trip', 'outdoor'] },
    { label: 'Happy Woman', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['woman', 'happy', 'smile', 'person', 'portrait'] },
    { label: 'Thinking Man', url: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=800&q=80', type: 'image', tags: ['man', 'thinking', 'serious', 'portrait', 'person'] },
  ],
  videos: [
    { label: 'Cloud Timelapse Sky', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4', type: 'video', tags: ['cloud', 'sky', 'timelapse', 'nature', 'blue'] },
    { label: 'City Traffic Busy', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4', type: 'video', tags: ['city', 'traffic', 'urban', 'busy', 'cars'] },
    { label: 'Ocean Waves Water', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', type: 'video', tags: ['ocean', 'sea', 'water', 'waves', 'blue'] },
    { label: 'Big Buck Bunny (Cartoon)', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', type: 'video', tags: ['cartoon', 'animation', 'funny', 'animal'] },
    { label: 'Elephant Dream (3D)', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4', type: 'video', tags: ['3d', 'sci-fi', 'tech', 'abstract'] }
  ]
};

export const TRANSLATIONS = {
  en: {
    // ... existing translations ...
    previewText: "Hello World",
    login: { title: 'Subloft Studio', subtitle: 'Professional AI Video Suite', label: 'Workspace ID / Username', placeholder: 'Enter your username...', button: 'Enter Studio', footer: 'Secure Workspace • Local Storage Encrypted', settings: 'Settings' },
    alerts: { deleteConfirm: 'Are you sure you want to delete this project?', deleteProject: 'Delete Project', genFailed: 'Generation failed. Check API Key.', resourcesNotReady: 'Resources not ready.', loadFailed: 'Failed to load project data.', shortScript: 'Please write a longer script first.', noMusic: 'Network error or invalid music file.', cancel: 'Cancel' },
    player: { loadingVideo: 'Loading Video...', loadingVisual: 'Loading Visual...' },
    dashboard: { title: 'My Projects', createNew: 'Create New Project', lastEdited: 'Last edited', delete: 'Delete', untitled: 'Untitled Project', logout: 'Log Out', workspace: 'WORKSPACE', backup: 'Backup (Export JSON)', restore: 'Restore (Import JSON)', shortcuts: 'Shortcuts' },
    nav: { script: 'Script', editor: 'Editor', export: 'Export' },
    header: { generate: 'Generate Speech', regenerate: 'Regenerate Audio', settings: 'Settings', back: 'Back', projectName: 'Project Name' },
    timeline: { tracks: { broll: "B-Roll / Overlays", brollLayer: "Layer", bg: "Background", fg: "Overlay", voice: "Voice (Main)", music: "Background Music (Click to Edit)", noMusic: "No Background Music", musicLabel: "Music" }, tools: { undo: "Undo", redo: "Redo", delete: "Delete", broll: "B-Roll", text: "Add Text", auto: "Auto-Match", snap: "Snap" } },
    script: { inputTitle: 'Script Input', formatHint: 'Format: "Name: Text"', castTitle: 'Cast & Voices', addSpeaker: 'Add Speaker', noSpeakers: 'No speakers defined.', quickInsert: 'Click to insert speaker:', addSpeakerHint: 'Add speakers to see quick tags', visualizationHint: 'Script visualization will appear here...', pending: 'Pending', placeholder: "Narrator: Once upon a time...", smartSplitTitle: "Smart Split Preview", smartSplitSub: "Auto-segments long text", voiceTypes: { preset: "Preset", custom: "Custom" }, cloning: { noSample: "No sample loaded", upload: "Upload", record: "Record", stop: "Stop", recording: "Recording...", readText: "Please read:", warning: "Note: Sample will be used as reference." }, settings: { speed: "Speed", style: "Tone", stylePlaceholder: "e.g. Happy, Serious" } },
    editor: { style: 'Subtitle Style', canvas: 'Canvas Format', properties: 'Properties', mixer: 'Audio Mixer', selectItem: 'Select an item to edit', uploadImage: "Upload Image", uploadMusic: "Upload Custom Music", splitLine: "Split Line", regenerate: "Regenerate", extendDuration: "Extend to End", props: { label: "Label", color: "Color", source: "Image/Video Source", text: "Subtitle Text", mixer: "Audio Mixer", voiceVol: "Voice Volume", musicVol: "Music Volume", bgTrack: "Background Track", noMusic: "No Music", custom: "Custom Track", opacity: "Opacity", fadeIn: "Fade In (s)", fadeOut: "Fade Out (s)", transform: "Transform", posX: "Pos X", posY: "Pos Y", scale: "Scale", rotate: "Rotation", reset: "Reset", ducking: "Auto Ducking", textContent: "Text Content", fontSize: "Font Size", fontColor: "Text Color", bgColor: "Bg Color", bgOpacity: "Bg Opacity" }, placeholders: { url: "https://... or upload above" } },
    subtitleStyles: { 'SIMPLE': 'Simple', 'FULL_SCREEN': 'Full Screen', 'FIXED_BOTTOM': 'Fixed Bottom', 'SPLIT': 'Split Screen', 'KINETIC': 'Kinetic', 'VIRAL': 'Viral', 'SKETCH': 'Sketch', 'STORYBOARD': 'Storyboard', 'KNOWLEDGE': 'Knowledge', 'EMOTION': 'Emotion', 'NEWS': 'News', 'INTERACTION': 'Interaction' },
    export: { ready: 'Ready to Export', readySub: 'Your project is ready to render.', video: 'Video', audio: 'Audio Only', download: 'Download File', exporting: 'Rendering...', complete: 'Export Complete!', status: { rendering: "Rendering Video...", complete: "Export Complete!", failed: "Export failed" }, format: "Format", quality: "Quality / Size", high: "High", medium: "Medium", low: "Low" },
    settings: { title: 'Settings', language: 'Language', theme: 'Theme', engine: 'AI Engine', gemini: 'Google Gemini (Official)', custom: 'Custom API (OpenAI/Index)', apiKey: 'API Key', baseUrl: 'Base URL', close: 'Close' },
    shortcuts: { title: "Keyboard Shortcuts", playPause: "Play / Pause", delete: "Delete Selected", undo: "Undo", redo: "Redo", seek: "Seek Backward / Forward", split: "Split Clip (Razor)", multiSelect: "Multi-Select", groupDrag: "Group Drag", snap: "Snap Toggle" }
  },
  zh: {
    // ... existing translations ...
    previewText: "你好世界",
    login: { title: 'Subloft 工作室', subtitle: '专业 AI 视频创作套件', label: '工作区 ID / 用户名', placeholder: '输入您的用户名...', button: '进入工作室', footer: '安全工作区 • 本地存储已加密', settings: '设置' },
    alerts: { deleteConfirm: '您确定要删除此项目吗？', deleteProject: '删除项目', genFailed: '生成失败。请检查 API Key。', resourcesNotReady: '资源未准备好。', loadFailed: '加载项目数据失败。', shortScript: '请先输入更多剧本内容。', noMusic: '网络错误或无效的音乐文件。', cancel: '取消' },
    player: { loadingVideo: '视频加载中...', loadingVisual: '画面加载中...' },
    dashboard: { title: '我的项目', createNew: '新建项目', lastEdited: '最后编辑', delete: '删除', untitled: '未命名项目', logout: '退出登录', workspace: '工作区', backup: '备份项目 (导出 JSON)', restore: '恢复项目 (导入 JSON)', shortcuts: '快捷键' },
    nav: { script: '剧本', editor: '剪辑', export: '导出' },
    header: { generate: '生成语音', regenerate: '重新生成', settings: '设置', back: '返回', projectName: '项目名称' },
    timeline: { tracks: { broll: "特效 / 贴纸轨道", brollLayer: "图层", bg: "背景层", fg: "覆盖层", voice: "人声轨道 (主)", music: "背景音乐轨道 (点击编辑)", noMusic: "无背景音乐", musicLabel: "背景音乐" }, tools: { undo: "撤销", redo: "重做", delete: "删除", broll: "添加画面", text: "添加文字", auto: "自动匹配", snap: "磁吸对齐" } },
    script: { inputTitle: '剧本输入', formatHint: '格式: "名字: 内容"', castTitle: '角色与配音', addSpeaker: '添加角色', noSpeakers: '暂无角色。', quickInsert: '点击插入角色:', addSpeakerHint: '添加角色以显示快速标签', visualizationHint: '剧本可视化将显示在这里...', pending: '等待生成', placeholder: "旁白: 很久很久以前...", smartSplitTitle: "智能分段预览", smartSplitSub: "自动分割长文本", voiceTypes: { preset: "预设", custom: "自定义" }, cloning: { noSample: "未加载样本", upload: "上传", record: "录音", stop: "停止", recording: "录音中...", readText: "请朗读:", warning: "注意: 样本仅供参考。" }, settings: { speed: "语速", style: "语气", stylePlaceholder: "例如: 开心, 严肃" } },
    editor: { style: '字幕样式', canvas: '画布比例', properties: '属性', mixer: '音频混音', selectItem: '选择一个对象进行编辑', uploadImage: "上传图片", uploadMusic: "上传自定义音乐", splitLine: "拆分行", regenerate: "重新生成", extendDuration: "拉伸至结尾", props: { label: "标签", color: "颜色", source: "图片/视频来源", text: "字幕文本", mixer: "音频混音器", voiceVol: "人声音量", musicVol: "音乐音量", bgTrack: "背景音乐", noMusic: "无音乐", custom: "自定义音乐", opacity: "不透明度", fadeIn: "淡入 (秒)", fadeOut: "淡出 (秒)", transform: "变换", posX: "位置 X", posY: "位置 Y", scale: "缩放", rotate: "旋转", reset: "重置", ducking: "自动闪避", textContent: "文字内容", fontSize: "字体大小", fontColor: "文字颜色", bgColor: "背景颜色", bgOpacity: "背景透明度" }, placeholders: { url: "https://... 或点击上方上传" } },
    subtitleStyles: { 'SIMPLE': '基础', 'FULL_SCREEN': '全屏', 'FIXED_BOTTOM': '底部固定', 'SPLIT': '分屏', 'KINETIC': '动效', 'VIRAL': '爆款', 'SKETCH': '手绘', 'STORYBOARD': '故事板', 'KNOWLEDGE': '知识', 'EMOTION': '情感', 'NEWS': '新闻', 'INTERACTION': '互动' },
    export: { ready: '准备导出', readySub: '您的项目已准备好渲染。', video: '视频', audio: '仅音频', download: '下载文件', exporting: '渲染中...', complete: '导出完成!', status: { rendering: "视频渲染中...", complete: "导出完成!", failed: "导出失败" }, format: "导出格式", quality: "画质 / 大小", high: "高画质", medium: "中等", low: "低 (压缩)" },
    settings: { title: '设置', language: '语言', theme: '主题', engine: 'AI 引擎', gemini: 'Google Gemini (官方)', custom: '自定义 API (OpenAI/Index)', apiKey: 'API 密钥', baseUrl: '接口地址 (Base URL)', close: '关闭' },
    shortcuts: { title: "键盘快捷键", playPause: "播放 / 暂停", delete: "删除选中项", undo: "撤销", redo: "重做", seek: "快退 / 快进", split: "剪切 / 拆分 (Razor)", multiSelect: "多选 (Shift+Click)", groupDrag: "成组拖动", snap: "磁吸 (Shift+Drag)" }
  }
};
