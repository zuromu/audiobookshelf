const { expect } = require('chai')
const sinon = require('sinon')

const SocketAuthority = require('../../server/SocketAuthority')
const TaskManager = require('../../server/managers/TaskManager')
const Task = require('../../server/objects/Task')

describe('SocketAuthority', () => {
  afterEach(() => {
    SocketAuthority.clients = {}
    TaskManager.tasks = []
    sinon.restore()
  })

  /**
   * @param {string[]} accessibleLibraryIds
   * @param {boolean} [isAdminOrUp]
   */
  function createUser(accessibleLibraryIds, isAdminOrUp = false) {
    return {
      isAdminOrUp,
      checkCanAccessLibrary: (libraryId) => accessibleLibraryIds.includes(libraryId)
    }
  }

  /**
   * @param {string} id
   * @param {object} user
   * @returns {import('sinon').SinonSpy}
   */
  function addClient(id, user) {
    const emit = sinon.spy()
    SocketAuthority.clients[id] = { id, user, socket: { emit } }
    return emit
  }

  describe('libraryEmitter', () => {
    it('only emits to clients that can access the library', () => {
      const allowedEmit = addClient('allowed', createUser(['library-1']))
      const deniedEmit = addClient('denied', createUser(['library-2']))

      SocketAuthority.libraryEmitter('author_updated', { id: 'author-1' }, 'library-1')

      expect(allowedEmit.calledOnceWith('author_updated', { id: 'author-1' })).to.be.true
      expect(deniedEmit.called).to.be.false
    })
  })

  describe('task events', () => {
    it('only emits task_started to clients that can access the task library', () => {
      const allowedEmit = addClient('allowed', createUser(['library-1']))
      const deniedEmit = addClient('denied', createUser(['library-2']))

      const task = new Task()
      task.setData('watcher-scan', { text: 'Scanning' }, null, true, { libraryId: 'library-1' })
      TaskManager.addTask(task)

      expect(allowedEmit.calledOnceWith('task_started')).to.be.true
      expect(deniedEmit.called).to.be.false
    })

    it('only emits task_finished to clients that can access the task library', () => {
      const allowedEmit = addClient('allowed', createUser(['library-1']))
      const deniedEmit = addClient('denied', createUser(['library-2']))

      const task = new Task()
      task.setData('watcher-scan', { text: 'Scanning' }, null, true, { libraryId: 'library-1' })
      TaskManager.addTask(task)
      allowedEmit.resetHistory()
      deniedEmit.resetHistory()

      TaskManager.taskFinished(task)

      expect(allowedEmit.calledOnceWith('task_finished')).to.be.true
      expect(deniedEmit.called).to.be.false
    })

    it('only emits tasks without a library to admins', () => {
      const adminEmit = addClient('admin', createUser([], true))
      const userEmit = addClient('user', createUser(['library-1']))

      const task = new Task()
      task.setData('embed-metadata', { text: 'Embedding' }, null, false, { libraryItemId: 'item-1' })
      TaskManager.addTask(task)

      expect(adminEmit.calledOnceWith('task_started')).to.be.true
      expect(userEmit.called).to.be.false
    })
  })
})
