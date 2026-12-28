import assert from 'node:assert/strict'
import { test } from 'node:test'
import { articleImages, imageEdit, locatePublishedImage, pictureReference } from '../app/utils/markdown.ts'
import { checkPictureUrls, pictureRows } from '../app/utils/pictureChecks.ts'

const original = '/api/media/89ca48b7-3653-46d8-922b-7c662237adb1.png'
const site = 'https://blog.example'
const inspect = body => articleImages(body).map(image => pictureReference(image, 'https://preview.example', site))

test('配图检查区分图库、静态资源、外站、本机、空地址及内嵌数据', () => {
  const images = inspect([
    '![图](' + site + original + '?w=320#part)', '![标志](/logo.png?d=2)',
    '![图](https://other.example' + original + '?signature=test)',
    '![导入](./流程图 (1).png)', '![空]()', '![嵌入](data:image/png;base64,QUJD)',
    '`![示例](not.png)`', '[文档](notes.md)', '~~~md', '![示例](foo.jpg)', '~~~',
  ].join('\n'))
  assert.deepEqual(images.map(item => item.kind), ['upload', 'asset', 'external', 'local', 'local', 'embedded'])
  assert.equal(images[0].path, original)
  assert.equal(images[1].url, 'https://preview.example/logo.png?d=2')
  assert.equal(images[2].path, 'https://other.example' + original)
  assert.equal(inspect('![图](https://user:demo@images.example/@2x.png?token=x)')[0].path, 'https://images.example/@2x.png')
  assert.equal(images[3].path, './流程图 (1).png')
  assert.ok(!JSON.stringify(images[5]).includes('QUJD'))
  const report = { total: 1, sources: [{ id: 'a', title: '文章', version: 3, images }] }
  const rows = pictureRows(report, { [original]: 'missing' }, new Map([[images[2].url, '加载失败']]))
  assert.deepEqual(rows.map(row => row.issue), ['原图不存在', undefined, '加载失败', '本机或相对路径', '缺少图片地址', undefined])
  assert.deepEqual(rows.map(row => row.occurrence), [1, 2, 3, 4, 5, 6])
  assert.equal(rows.at(-1).skipped, '内嵌图片')
})

test('定位使用发布稿的次序，移入草稿后要能唯一对应，不能把同名图或代码当成原图', () => {
  const image = '![甲](./图 (1).png "题注")'
  const second = '![乙](./图 (1).png)'
  const live = image + ' ' + second
  const body = '`' + image + '`\n\n' + second + '\n\n' + image
  const target = locatePublishedImage(body, live, 1)
  assert.equal(target.line, 5)
  const edit = imageEdit(target.target, original)
  assert.equal(body.slice(0, edit.from) + edit.insert + body.slice(edit.to), body.slice(0, body.lastIndexOf(image)) + image.replace('./图 (1).png', original))
  assert.equal(locatePublishedImage(body, live, 2).line, 3)
  assert.equal(locatePublishedImage(body, live, 3), undefined)
  assert.equal(locatePublishedImage(second, live, 1), undefined)
  assert.equal(locatePublishedImage(image + '\n' + image, live, 1), undefined)
  assert.equal(locatePublishedImage(image, image + image, 1), undefined)
  assert.equal(locatePublishedImage(image + image, image + image, 2).target.from, image.length + image.indexOf('./'))
})

test('检查图片地址时去重并限制并行数，中断后不再发起后续请求', async () => {
  const images = Array.from({ length: 18 }, (_, i) => ({ url: 'https://img.example/' + (i % 9) }))
  let current = 0, peak = 0, count = 0
  const progress = []
  const result = await checkPictureUrls(images, new AbortController().signal, (done, total) => progress.push([done, total]), async () => {
    count++
    peak = Math.max(peak, ++current)
    await Promise.resolve()
    current--
    return ''
  })
  assert.equal(count, 9)
  assert.equal(result.size, count)
  assert.deepEqual(progress.at(-1), [9, 9])
  assert.equal(peak, 4)
  const stop = new AbortController()
  count = 0
  await assert.rejects(checkPictureUrls(images, stop.signal, undefined, async () => {
    count++
    stop.abort()
    return ''
  }), { name: 'AbortError' })
  assert.equal(count, 1)
})
