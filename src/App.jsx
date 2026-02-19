import { useState, useEffect, useRef, useCallback } from 'react'
import JSZip from 'jszip'

const MIN_SLICE_SIZE = 10
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const JPG_QUALITY = 0.92
const DEFAULT_ROWS = 3
const DEFAULT_COLS = 3

function App() {
  const [image, setImage] = useState(null)
  const [imageName, setImageName] = useState('')
  const [imageType, setImageType] = useState('image/png')
  const [rows, setRows] = useState(DEFAULT_ROWS)
  const [cols, setCols] = useState(DEFAULT_COLS)
  const [rowPositions, setRowPositions] = useState([])
  const [colPositions, setColPositions] = useState([])
  const [activeTab, setActiveTab] = useState('edit')
  const [exportFormat, setExportFormat] = useState('original')
  const [slices, setSlices] = useState([])
  const [dragging, setDragging] = useState(null)
  const [error, setError] = useState('')
  const [hoveredSlice, setHoveredSlice] = useState(null)
  const [showTooltip, setShowTooltip] = useState(false)
  const hoverTimerRef = useRef(null)
  
  const canvasRef = useRef(null)
  const containerRef = useRef(null)

  const getEqualPositions = useCallback((count, totalSize) => {
    const positions = []
    const step = totalSize / count
    for (let i = 1; i < count; i++) {
      positions.push(step * i)
    }
    return positions
  }, [])

  const resetGrid = useCallback(() => {
    if (!image) return
    setRowPositions(getEqualPositions(rows, image.height))
    setColPositions(getEqualPositions(cols, image.width))
  }, [image, rows, cols, getEqualPositions])

  const loadImage = useCallback((file) => {
    if (file.size > MAX_IMAGE_SIZE) {
      setError('文件过大，请上传 10MB 以内的图片')
      return
    }
    
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = () => {
        setImage(img)
        setImageName(file.name.replace(/\.[^/.]+$/, ''))
        setImageType(file.type)
        setRowPositions(getEqualPositions(DEFAULT_ROWS, img.height))
        setColPositions(getEqualPositions(DEFAULT_COLS, img.width))
        setRows(DEFAULT_ROWS)
        setCols(DEFAULT_COLS)
        setActiveTab('edit')
        setError('')
        setSlices([])
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  }, [getEqualPositions])

  const loadImageFromUrl = useCallback((url) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const urlObj = new URL(url)
      const pathname = urlObj.pathname
      const filename = pathname.substring(pathname.lastIndexOf('/') + 1)
      const nameWithoutExt = filename.replace(/\.[^/.]+$/, '') || 'image'
      
      setImage(img)
      setImageName(nameWithoutExt)
      setImageType('image/png')
      setRowPositions(getEqualPositions(DEFAULT_ROWS, img.height))
      setColPositions(getEqualPositions(DEFAULT_COLS, img.width))
      setRows(DEFAULT_ROWS)
      setCols(DEFAULT_COLS)
      setActiveTab('edit')
      setError('')
      setSlices([])
    }
    img.onerror = () => {
      setError('无法读取远程图片（跨域限制），请下载图片后使用本地上传')
    }
    img.src = url
  }, [getEqualPositions])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const imgUrl = params.get('img')
    if (imgUrl) {
      loadImageFromUrl(imgUrl)
    }
  }, [loadImageFromUrl])

  useEffect(() => {
    if (!image || activeTab !== 'edit') return

    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    canvas.width = image.width
    canvas.height = image.height

    ctx.drawImage(image, 0, 0)

    ctx.strokeStyle = '#3b82f6'
    ctx.lineWidth = 2

    rowPositions.forEach(pos => {
      ctx.beginPath()
      ctx.moveTo(0, pos)
      ctx.lineTo(image.width, pos)
      ctx.stroke()
    })

    colPositions.forEach(pos => {
      ctx.beginPath()
      ctx.moveTo(pos, 0)
      ctx.lineTo(pos, image.height)
      ctx.stroke()
    })
  }, [image, rowPositions, colPositions, activeTab])

  const handleMouseDown = (e) => {
    if (!image) return

    const rect = canvasRef.current.getBoundingClientRect()
    const x = (e.clientX - rect.left) * (image.width / rect.width)
    const y = (e.clientY - rect.top) * (image.height / rect.height)

    for (let i = 0; i < rowPositions.length; i++) {
      if (Math.abs(y - rowPositions[i]) < 10) {
        setDragging({ type: 'row', index: i })
        return
      }
    }

    for (let i = 0; i < colPositions.length; i++) {
      if (Math.abs(x - colPositions[i]) < 10) {
        setDragging({ type: 'col', index: i })
        return
      }
    }
  }

  const handleMouseMove = (e) => {
    if (!dragging || !image) return

    const rect = canvasRef.current.getBoundingClientRect()
    const x = (e.clientX - rect.left) * (image.width / rect.width)
    const y = (e.clientY - rect.top) * (image.height / rect.height)

    if (dragging.type === 'row') {
      const newPositions = [...rowPositions]
      const index = dragging.index
      
      let minY = 0
      let maxY = image.height
      
      if (index > 0) {
        minY = rowPositions[index - 1] + MIN_SLICE_SIZE
      }
      if (index < rowPositions.length - 1) {
        maxY = rowPositions[index + 1] - MIN_SLICE_SIZE
      }
      
      if (index === 0) {
        minY = MIN_SLICE_SIZE
      }
      if (index === rowPositions.length - 1) {
        maxY = image.height - MIN_SLICE_SIZE
      }
      
      newPositions[index] = Math.max(minY, Math.min(maxY, y))
      setRowPositions(newPositions)
    } else {
      const newPositions = [...colPositions]
      const index = dragging.index
      
      let minX = 0
      let maxX = image.width
      
      if (index > 0) {
        minX = colPositions[index - 1] + MIN_SLICE_SIZE
      }
      if (index < colPositions.length - 1) {
        maxX = colPositions[index + 1] - MIN_SLICE_SIZE
      }
      
      if (index === 0) {
        minX = MIN_SLICE_SIZE
      }
      if (index === colPositions.length - 1) {
        maxX = image.width - MIN_SLICE_SIZE
      }
      
      newPositions[index] = Math.max(minX, Math.min(maxX, x))
      setColPositions(newPositions)
    }
  }

  const handleMouseUp = () => {
    setDragging(null)
  }

  const handleMouseLeave = () => {
    setDragging(null)
  }

  const getSliceRects = () => {
    const rects = []
    const allRows = [0, ...rowPositions, image.height]
    const allCols = [0, ...colPositions, image.width]

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        rects.push({
          x: allCols[c],
          y: allRows[r],
          width: allCols[c + 1] - allCols[c],
          height: allRows[r + 1] - allRows[r],
          row: r,
          col: c
        })
      }
    }
    return rects
  }

  const generateSlices = () => {
    if (!image) return

    const rects = getSliceRects()
    const newSlices = []

    rects.forEach((rect, index) => {
      const canvas = document.createElement('canvas')
      canvas.width = rect.width
      canvas.height = rect.height
      const ctx = canvas.getContext('2d')

      if (exportFormat === 'jpg' || (exportFormat === 'original' && imageType === 'image/jpeg')) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, rect.width, rect.height)
      }

      ctx.drawImage(
        image,
        rect.x, rect.y, rect.width, rect.height,
        0, 0, rect.width, rect.height
      )

      let type = 'image/png'
      if (exportFormat === 'jpg') {
        type = 'image/jpeg'
      } else if (exportFormat === 'original') {
        type = imageType
      }

      const dataUrl = type === 'image/jpeg' 
        ? canvas.toDataURL(type, JPG_QUALITY)
        : canvas.toDataURL(type)

      const base64Length = dataUrl.length - (dataUrl.indexOf(',') + 1)
      const fileSizeBytes = Math.floor(base64Length * 0.75)

      const ext = type === 'image/jpeg' ? 'jpg' : 'png'
      const truncatedName = imageName.substring(0, 30)
      const sliceName = `${truncatedName}_${String(index + 1).padStart(2, '0')}.${ext}`

      newSlices.push({
        dataUrl,
        name: sliceName,
        index,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        fileSizeBytes
      })
    })

    setSlices(newSlices)
    setActiveTab('result')
  }

  const downloadSlice = (slice) => {
    const link = document.createElement('a')
    link.download = slice.name
    link.href = slice.dataUrl
    link.click()
  }

  const downloadAll = async () => {
    const zip = new JSZip()
    
    slices.forEach(slice => {
      const base64 = slice.dataUrl.split(',')[1]
      zip.file(slice.name, base64, { base64: true })
    })

    const truncatedName = imageName.substring(0, 30)
    const content = await zip.generateAsync({ type: 'blob' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(content)
    link.download = `${truncatedName}_slices.zip`
    link.click()
  }

  const setPreset = (r, c) => {
    setRows(r)
    setCols(c)
    if (image) {
      setRowPositions(getEqualPositions(r, image.height))
      setColPositions(getEqualPositions(c, image.width))
    }
  }

  const getCursor = () => {
    if (!dragging) return 'default'
    return dragging.type === 'row' ? 'row-resize' : 'col-resize'
  }

  return (
    <div className="flex h-screen bg-gray-100">
      <div className="w-72 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
            </svg>
            切图小能手
          </h1>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
              {error}
            </div>
          )}

          <>
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">导出格式</label>
              <select 
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value)}
                disabled={!image || activeTab === 'result'}
              >
                <option value="original">原始格式 (默认)</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
              </select>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">行列设置</label>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">行数 (Row)</label>
                  <div className="flex items-center gap-2">
                    <button 
                      className="w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => {
                        const newRows = Math.max(1, rows - 1)
                        setRows(newRows)
                        if (image) {
                          setRowPositions(getEqualPositions(newRows, image.height))
                        }
                      }}
                      disabled={!image || activeTab === 'result'}
                    >-</button>
                    <span className="flex-1 text-center font-medium">{rows}</span>
                    <button 
                      className="w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => {
                        const newRows = Math.min(10, rows + 1)
                        setRows(newRows)
                        if (image) {
                          setRowPositions(getEqualPositions(newRows, image.height))
                        }
                      }}
                      disabled={!image || activeTab === 'result'}
                    >+</button>
                  </div>
                </div>
                <div className="flex-1">
                  <label className="block text-xs text-gray-500 mb-1">列数 (Col)</label>
                  <div className="flex items-center gap-2">
                    <button 
                      className="w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => {
                        const newCols = Math.max(1, cols - 1)
                        setCols(newCols)
                        if (image) {
                          setColPositions(getEqualPositions(newCols, image.width))
                        }
                      }}
                      disabled={!image || activeTab === 'result'}
                    >-</button>
                    <span className="flex-1 text-center font-medium">{cols}</span>
                    <button 
                      className="w-8 h-8 bg-gray-100 hover:bg-gray-200 rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => {
                        const newCols = Math.min(10, cols + 1)
                        setCols(newCols)
                        if (image) {
                          setColPositions(getEqualPositions(newCols, image.width))
                        }
                      }}
                      disabled={!image || activeTab === 'result'}
                    >+</button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">快捷预设</label>
              <div className="grid grid-cols-2 gap-2">
                <button 
                  className="px-3 py-2 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => setPreset(2, 2)}
                  disabled={!image || activeTab === 'result'}
                >
                  2x2 四宫格
                </button>
                <button 
                  className="px-3 py-2 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => setPreset(3, 3)}
                  disabled={!image || activeTab === 'result'}
                >
                  3x3 九宫格
                </button>
                <button 
                  className="px-3 py-2 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => setPreset(3, 2)}
                  disabled={!image || activeTab === 'result'}
                >
                  3x2 六宫格
                </button>
                <button 
                  className="px-3 py-2 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => setPreset(1, 3)}
                  disabled={!image || activeTab === 'result'}
                >
                  1x3 横向长图
                </button>
              </div>
            </div>

            <button 
              className="w-full mb-4 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={resetGrid}
              disabled={!image || activeTab === 'result'}
            >
              ↺ 重置分割线
            </button>

            <button 
              className="w-full px-4 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={generateSlices}
              disabled={!image || activeTab === 'result'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              立即切割
            </button>
          </>
        </div>

        <div className="p-4 border-t border-gray-200 text-xs text-gray-500">
          <div className="flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            纯本地处理，不上传服务器
          </div>
          <div className="mt-1">v1.0.0</div>
        </div>
      </div>

      <div className="flex-1 flex flex-col">
        <div className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <button 
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'edit' ? 'bg-blue-50 text-blue-600' : 'text-gray-600 hover:bg-gray-100'}`}
              onClick={() => setActiveTab('edit')}
              disabled={!image}
            >
              🖼️ 编辑原图
            </button>
            <button 
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'result' ? 'bg-blue-50 text-blue-600' : 'text-gray-600 hover:bg-gray-100'}`}
              onClick={() => image && setActiveTab('result')}
              disabled={!image}
            >
              🥔 导出结果
            </button>
          </div>
          <div className="flex items-center gap-3">
            {activeTab === 'result' && slices.length > 0 && (
              <button 
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                onClick={downloadAll}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                全部打包下载
              </button>
            )}
            {(!image || activeTab === 'edit') && (
              <label className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium cursor-pointer transition-colors flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                上传图片
                <input 
                  type="file" 
                  className="hidden" 
                  accept="image/jpeg,image/png"
                  onChange={(e) => {
                    if (e.target.files[0]) {
                      loadImage(e.target.files[0])
                    }
                  }}
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-gray-100 p-8" ref={containerRef}>
          {!image ? (
            <div 
              className="h-full flex items-center justify-center"
              onDragOver={(e) => {
                e.preventDefault()
                e.currentTarget.classList.add('bg-blue-50')
              }}
              onDragLeave={(e) => {
                e.currentTarget.classList.remove('bg-blue-50')
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.currentTarget.classList.remove('bg-blue-50')
                const file = e.dataTransfer.files[0]
                if (file && (file.type === 'image/jpeg' || file.type === 'image/png')) {
                  loadImage(file)
                } else if (file) {
                  setError('只支持 JPG 和 PNG 格式图片')
                }
              }}
            >
              <div className="text-center">
                <div className="w-32 h-32 mx-auto mb-8 bg-gradient-to-br from-blue-100 to-blue-200 rounded-3xl flex items-center justify-center shadow-lg">
                  <svg className="w-16 h-16 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-800 mb-3">点击或拖拽上传图片</h2>
                <p className="text-gray-500 text-base mb-8">支持 JPG、PNG，最大 10MB</p>
                <label className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white text-lg font-semibold rounded-xl shadow-lg cursor-pointer transition-all hover:scale-105 hover:shadow-xl">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  选择图片上传
                  <input 
                    type="file" 
                    className="hidden" 
                    accept="image/jpeg,image/png"
                    onChange={(e) => {
                      if (e.target.files[0]) {
                        loadImage(e.target.files[0])
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          ) : activeTab === 'edit' ? (
            <div className="flex items-center justify-center min-h-full">
              <div 
                className="relative bg-gray-200 shadow-lg"
                style={{ maxWidth: '100%', maxHeight: '100%' }}
              >
                <canvas 
                  ref={canvasRef}
                  style={{ 
                    display: 'block', 
                    maxWidth: '100%', 
                    maxHeight: 'calc(100vh - 180px)',
                    cursor: getCursor()
                  }}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseLeave}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-center min-h-full pt-4">
              <div 
                className="relative bg-gray-300 p-2 shadow-lg inline-block"
              >
                {(() => {
                  const rects = getSliceRects()
                  const maxWidth = 1200
                  const maxHeight = 900
                  const scaleX = maxWidth / image.width
                  const scaleY = maxHeight / image.height
                  const scale = Math.min(scaleX, scaleY, 1)
                  
                  return (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: rects.map((rect, i) => {
                          if (i < cols) return `${rect.width * scale}px`;
                          return null;
                        }).filter(Boolean).join(' '),
                        gridTemplateRows: rects.filter((_, i) => i % cols === 0).map(rect => `${rect.height * scale}px`).join(' '),
                        gap: `${Math.max(1, 2 * scale)}px`
                      }}
                    >
                      {slices.map((slice, index) => {
                        const rect = rects[index]
                        return (
                          <div 
                            key={index}
                            className="relative group cursor-pointer bg-white"
                            style={{ 
                              width: `${rect.width * scale}px`,
                              height: `${rect.height * scale}px`
                            }}
                            onClick={() => downloadSlice(slice)}
                            onMouseEnter={() => {
                              setHoveredSlice(slice)
                              hoverTimerRef.current = setTimeout(() => {
                                setShowTooltip(true)
                              }, 1000)
                            }}
                            onMouseLeave={() => {
                              if (hoverTimerRef.current) {
                                clearTimeout(hoverTimerRef.current)
                              }
                              setHoveredSlice(null)
                              setShowTooltip(false)
                            }}
                          >
                            <img 
                              src={slice.dataUrl} 
                              alt={`slice-${index}`}
                              className="block w-full h-full"
                              style={{
                                width: `${rect.width * scale}px`,
                                height: `${rect.height * scale}px`
                              }}
                            />
                            <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-30 transition-all flex items-center justify-center">
                              <div className="opacity-0 group-hover:opacity-100 transition-all">
                                <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-lg">
                                  <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                  </svg>
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>
              
              {showTooltip && hoveredSlice && (
                <div className="fixed bottom-8 left-1/2 transform -translate-x-1/2 bg-gray-900 text-white px-6 py-4 rounded-xl shadow-2xl z-50">
                  <div className="font-semibold mb-2 text-lg">{hoveredSlice.name}</div>
                  <div className="flex gap-6 text-sm">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                      </svg>
                      <span>{hoveredSlice.width} × {hoveredSlice.height} px</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span>
                        {hoveredSlice.fileSizeBytes < 1024 
                          ? `${hoveredSlice.fileSizeBytes} B` 
                          : hoveredSlice.fileSizeBytes < 1024 * 1024 
                            ? `${(hoveredSlice.fileSizeBytes / 1024).toFixed(1)} KB` 
                            : `${(hoveredSlice.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        }
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
