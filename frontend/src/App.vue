<script setup>
import { ref, computed, nextTick } from 'vue'
import { marked } from 'marked'

const url = ref('http://localhost:7020/ai/bailian/agent/stream')
const message = ref('')
const status = ref('disconnected') // disconnected | connecting | connected
const output = ref('')
const outputEl = ref(null)
let eventSource = null

const renderedOutput = computed(() => {
  if (!output.value) return ''
  return marked.parse(output.value)
})

function buildUrl() {
  const base = url.value.trim()
  if (!base) return ''
  const target = new URL(base)
  if (message.value.trim()) {
    target.searchParams.set('message', message.value.trim())
  }
  return `/sse-proxy?target=${encodeURIComponent(target.toString())}`
}

function extractText(raw) {
  try {
    const obj = JSON.parse(raw)
    if (typeof obj === 'string') return obj
    for (const key of ['content', 'text', 'data', 'message', 'result', 'answer', 'choices']) {
      if (obj[key] !== undefined) {
        if (key === 'choices' && Array.isArray(obj[key]) && obj[key].length > 0) {
          const delta = obj[key][0]?.delta
          if (delta?.content) return delta.content
          if (delta?.text) return delta.text
        }
        return String(obj[key])
      }
    }
    return JSON.stringify(obj, null, 2)
  } catch {
    return raw
  }
}

function scrollBottom() {
  nextTick(() => {
    const el = outputEl.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function connect() {
  if (status.value === 'connected' || status.value === 'connecting') return

  const target = buildUrl()
  if (!target) return

  status.value = 'connecting'
  output.value = ''

  eventSource = new EventSource(target)

  eventSource.onopen = () => {
    status.value = 'connected'
  }

  eventSource.onmessage = (event) => {
    if (event.data === '[DONE]') {
      disconnect()
      return
    }
    const text = extractText(event.data)
    output.value += text
    scrollBottom()
  }

  eventSource.onerror = () => {
    if (status.value === 'connecting') {
      output.value += '\n[连接失败，请检查 URL 是否正确]\n'
    }
    disconnect()
  }
}

function disconnect() {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
  status.value = 'disconnected'
}

function clearOutput() {
  output.value = ''
}
</script>

<template>
  <div class="container">
    <header>
      <h1>SSE Client</h1>
      <p class="subtitle">Server-Sent Events 流式数据调试工具</p>
    </header>

    <div class="form">
      <div class="field">
        <label for="url">URL</label>
        <input
          id="url"
          v-model="url"
          type="text"
          placeholder="输入 SSE 服务端完整 URL"
          :disabled="status !== 'disconnected'"
        />
      </div>

      <div class="field">
        <label for="message">Message</label>
        <textarea
          id="message"
          v-model="message"
          placeholder="输入消息内容（作为 URL query 参数 message 发送）"
          rows="2"
          :disabled="status !== 'disconnected'"
        ></textarea>
      </div>

      <div class="actions">
        <button
          v-if="status === 'disconnected'"
          class="btn btn-primary"
          @click="connect"
        >
          连接
        </button>
        <button
          v-else
          class="btn btn-danger"
          @click="disconnect"
        >
          {{ status === 'connecting' ? '取消' : '断开' }}
        </button>
        <button class="btn btn-secondary" @click="clearOutput">清空</button>
        <span class="status" :class="status">
          <span class="dot"></span>
          {{ status === 'connected' ? '已连接' : status === 'connecting' ? '连接中...' : '未连接' }}
        </span>
      </div>
    </div>

    <div class="output-wrapper">
      <div class="output-header">
        <span>响应内容</span>
        <span class="output-meta" v-if="output">{{ output.length }} 字符</span>
      </div>
      <div ref="outputEl" class="output markdown-body">
        <div v-if="output" v-html="renderedOutput"></div>
        <span v-else class="placeholder">连接 SSE 服务端后，流式数据将在此处显示...</span>
      </div>
    </div>
  </div>
</template>
