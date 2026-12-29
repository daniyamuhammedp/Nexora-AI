
/* Manages the knowledge base document list, search, filters, upload and document details. */

import { useEffect, useMemo, useRef, useState } from 'react'
import api from '../services/api'
import {
  Search,
  Upload,
  FileText,
  File,
  MoreVertical,
  Trash2,
  Eye,
  X,
  Database,
  CheckCircle2,
  Clock3,
  FolderOpen,
  Plus,
} from 'lucide-react'

const supportedExtensions = ['pdf', 'txt']

function getFileType(fileName) {
  return fileName.split('.').pop()?.toUpperCase() || 'FILE'
}

function getFileIcon(type) {
  if (['PDF', 'TXT'].includes(type)) return FileText
  return File
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function mapDocument(document) {
  const name = document.original_name || document.name
  const status = document.status?.toLowerCase()

  return {
    id: document.id,
    name,
    type: getFileType(name),
    sizeBytes: Number(document.file_size) || 0,
    size: formatFileSize(document.file_size || 0),
    category: 'General',
    uploadedAt: document.created_at
      ? new Date(document.created_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : 'Just now',
    status: status === 'indexed'
      ? 'Indexed'
      : ['uploaded', 'processing'].includes(status)
        ? 'Processing'
        : 'Failed',
    description: status === 'indexed'
      ? 'Document text is indexed and available for AI retrieval.'
      : 'Document indexing status is shown here.',
  }
}

function KnowledgeBase() {
  const fileInputRef = useRef(null)

  const [documents, setDocuments] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedDocument, setSelectedDocument] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [menuDocumentId, setMenuDocumentId] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadTrigger, setLoadTrigger] = useState(0)

  useEffect(() => {
    let cancelled = false

    const loadDocuments = async () => {
      try {
        const response = await api.get('/documents')

        if (!cancelled) {
          if (!Array.isArray(response.data.documents)) {
            throw new Error('Invalid documents response from server.')
          }
          setDocuments(response.data.documents.map(mapDocument))
          setLoadFailed(false)
        }
      } catch (error) {
        if (!cancelled) {
          setLoadFailed(true)
          setFeedback(
            error.response?.data?.message || error.message || 'Unable to load documents.',
          )
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    loadDocuments()

    return () => {
      cancelled = true
    }
  }, [loadTrigger])

  const categories = [
    'All',
    'General',
  ]

  const filteredDocuments = useMemo(() => {
    return documents.filter((document) => {
      const matchesSearch = document.name
        .toLowerCase()
        .includes(searchQuery.toLowerCase())

      const matchesCategory =
        selectedCategory === 'All' ||
        document.category === selectedCategory

      return matchesSearch && matchesCategory
    })
  }, [documents, searchQuery, selectedCategory])

  const indexedCount = documents.filter(
    (document) => document.status === 'Indexed'
  ).length

  const processingCount = documents.filter(
    (document) => document.status === 'Processing'
  ).length

  const totalSize = documents.reduce((total, document) => total + document.sizeBytes, 0)

  const openFilePicker = () => {
    fileInputRef.current?.click()
  }

  const handleFileUpload = async (event) => {
    const selectedFiles = Array.from(event.target.files || [])

    if (selectedFiles.length === 0) return

    const validFiles = selectedFiles.filter((file) => {
      const extension = file.name.split('.').pop()?.toLowerCase()
      return supportedExtensions.includes(extension)
    })

    const invalidCount = selectedFiles.length - validFiles.length

    event.target.value = ''

    if (validFiles.length === 0) {
      setFeedback('Only PDF and TXT files can be uploaded.')
      return
    }

    setFeedback('')
    setIsUploading(true)

    const uploadedDocuments = []
    const failures = []

    for (const file of validFiles) {
      const formData = new FormData()
      formData.append('document', file)

      try {
        const response = await api.post('/documents/upload', formData)
        uploadedDocuments.push(mapDocument(response.data.document))

        if (response.data.document.status === 'failed') {
          failures.push(`${file.name}: ${response.data.message}`)
        }
      } catch (error) {
        failures.push(
          `${file.name}: ${error.response?.data?.message || 'Upload failed.'}`,
        )
      }
    }

    if (uploadedDocuments.length > 0) {
      setDocuments((previousDocuments) => [
        ...uploadedDocuments,
        ...previousDocuments,
      ])
    }

    const skippedMessage = invalidCount > 0
      ? ` ${invalidCount} unsupported file(s) skipped; only PDF and TXT are supported.`
      : ''
    const failureMessage = failures.length > 0
      ? ` ${failures.join(' ')}`
      : ''

    setFeedback(
      `${uploadedDocuments.length} of ${validFiles.length} supported file(s) uploaded.${skippedMessage}${failureMessage}`,
    )
    setIsUploading(false)
  }

  const handleDelete = async (documentId) => {
    const document = documents.find((item) => item.id === documentId)
    if (!window.confirm(`Delete ${document?.name || 'this document'} and its indexed vectors?`)) {
      return
    }

    setFeedback('')

    try {
      await api.delete(`/documents/${documentId}`)
      setDocuments((previousDocuments) =>
        previousDocuments.filter((document) => document.id !== documentId)
      )

      if (selectedDocument?.id === documentId) {
        setSelectedDocument(null)
      }

      setFeedback('Document and its indexed vectors were deleted.')
    } catch (error) {
      setFeedback(
        error.response?.data?.message || 'Unable to delete this document.',
      )
    } finally {
      setMenuDocumentId(null)
    }
  }

  const getStatusStyle = (status) => {
    if (status === 'Indexed') {
      return 'bg-green-50 text-green-700'
    }

    if (status === 'Processing') {
      return 'bg-amber-50 text-amber-700'
    }

    return 'bg-red-50 text-red-700'
  }

  return (
    <div className="space-y-6">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.txt"
        onChange={handleFileUpload}
        disabled={isLoading || isUploading}
        className="hidden"
      />

      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            Knowledge Base
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage company documents and knowledge sources.
          </p>
        </div>

        <button
          type="button"
          onClick={openFilePicker}
          disabled={isLoading || isUploading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus size={17} />
          {isUploading ? 'Uploading and indexing...' : 'Upload documents'}
        </button>
      </div>

      {/* Feedback message */}
      {feedback && (
        <div role={loadFailed ? 'alert' : 'status'} className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 text-sm ${loadFailed ? 'border border-red-200 bg-red-50 text-red-700' : 'border border-purple-100 bg-purple-50 text-purple-700'}`}>
          <span>{feedback}</span>
          <div className="flex shrink-0 items-center gap-2">
            {loadFailed && (
              <button
                type="button"
                onClick={() => {
                  setFeedback('')
                  setIsLoading(true)
                  setLoadTrigger(trigger => trigger + 1)
                }}
                className="font-semibold underline"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback('')}
              aria-label="Dismiss message"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Documents</p>
            <div className="rounded-lg bg-purple-50 p-2 text-purple-600">
              <FileText size={19} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold text-gray-900">
            {documents.length}
          </p>
          <p className="mt-1 text-xs text-gray-400">Documents in your library</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Indexed Documents</p>
            <div className="rounded-lg bg-green-50 p-2 text-green-600">
              <CheckCircle2 size={19} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold text-gray-900">
            {indexedCount}
          </p>
          <p className="mt-1 text-xs text-gray-400">Marked as indexed</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Processing</p>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Clock3 size={19} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold text-gray-900">
            {processingCount}
          </p>
          <p className="mt-1 text-xs text-gray-400">Waiting for processing</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Storage Used</p>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <Database size={19} />
            </div>
          </div>
          <p className="mt-3 text-2xl font-semibold text-gray-900">
            {formatFileSize(totalSize)}
          </p>
          <p className="mt-1 text-xs text-gray-400">Combined uploaded file sizes</p>
        </div>
      </div>

      {/* Upload area */}
      <div className="rounded-xl border-2 border-dashed border-gray-200 bg-white px-6 py-9 text-center transition hover:border-purple-300">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
          <Upload size={23} />
        </div>

        <h3 className="mt-4 text-base font-semibold text-gray-900">
          Upload your company documents
        </h3>

        <p className="mt-2 text-sm text-gray-500">
          Add PDF and TXT files to index them for AI retrieval.
        </p>

        <button
          type="button"
          onClick={openFilePicker}
          disabled={isLoading || isUploading}
          className="mt-5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="inline-flex items-center gap-2">
            <Upload size={16} />
            Browse files
          </span>
        </button>

        <p className="mt-3 text-xs text-gray-400">
          Supported: PDF and TXT files
        </p>
      </div>

      {/* Document list */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-gray-100 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-semibold text-gray-900">All Documents</h2>
            <p className="mt-1 text-xs text-gray-500">
              Browse and manage your uploaded documents.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search documents..."
                className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-purple-400 sm:w-56"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-purple-400"
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category === 'All' ? 'All Categories' : category}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="px-6 py-16 text-center text-sm text-gray-500">
            Loading documents...
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FolderOpen
              size={35}
              className="mx-auto text-gray-300"
            />
            <h3 className="mt-3 font-medium text-gray-800">
              No documents found
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Try changing your search or category filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Document</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Size</th>
                  <th className="px-5 py-3 font-medium">Uploaded</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredDocuments.map((document) => {
                  const Icon = getFileIcon(document.type)

                  return (
                    <tr
                      key={document.id}
                      className="transition hover:bg-gray-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="rounded-lg bg-purple-50 p-2.5 text-purple-600">
                            <Icon size={19} />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-800">
                              {document.name}
                            </p>
                            <p className="mt-1 text-xs text-gray-400">
                              {document.type}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-600">
                        {document.category}
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-600">
                        {document.size}
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-600">
                        {document.uploadedAt}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(document.status)}`}
                        >
                          {document.status}
                        </span>
                      </td>

                      <td className="relative px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedDocument(document)}
                            title="View document details"
                            className="rounded-lg p-2 text-gray-500 hover:bg-purple-50 hover:text-purple-600"
                          >
                            <Eye size={17} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setMenuDocumentId(
                                menuDocumentId === document.id
                                  ? null
                                  : document.id
                              )
                            }
                            title="More actions"
                            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                          >
                            <MoreVertical size={17} />
                          </button>
                        </div>

                        {menuDocumentId === document.id && (
                          <div className="absolute right-8 top-12 z-20 w-36 rounded-lg border border-gray-200 bg-white p-1 text-left shadow-lg">
                            <button
                              type="button"
                              onClick={() => handleDelete(document.id)}
                              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                            >
                              <Trash2 size={15} />
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
          Showing {filteredDocuments.length} of {documents.length} documents
        </div>
      </div>

      {/* Document details modal */}
      {selectedDocument && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedDocument(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-purple-50 p-3 text-purple-600">
                  {(() => {
                    const Icon = getFileIcon(selectedDocument.type)
                    return <Icon size={22} />
                  })()}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">
                    Document Details
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {selectedDocument.type} document
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDocument(null)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <p className="text-xs text-gray-400">File name</p>
                <p className="mt-1 break-all text-sm font-medium text-gray-800">
                  {selectedDocument.name}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-400">File size</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {selectedDocument.size}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Category</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {selectedDocument.category}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Uploaded</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {selectedDocument.uploadedAt}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Status</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {selectedDocument.status}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-400">Description</p>
                <p className="mt-1 text-sm leading-6 text-gray-600">
                  {selectedDocument.description}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDocument(null)}
              className="mt-6 w-full rounded-lg bg-purple-600 py-2.5 text-sm font-medium text-white hover:bg-purple-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default KnowledgeBase
