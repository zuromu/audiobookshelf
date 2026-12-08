const { expect } = require('chai')
const sinon = require('sinon')
const { Sequelize } = require('sequelize')
const Path = require('path')
const os = require('os')

global.MetadataPath = Path.join(os.tmpdir(), 'audiobookshelf-test')

const Database = require('../../../server/Database')
const Logger = require('../../../server/Logger')
const SocketAuthority = require('../../../server/SocketAuthority')
const PlaybackSessionManager = require('../../../server/managers/PlaybackSessionManager')

describe('PlaybackSessionManager - syncSession', () => {
  /** @type {PlaybackSessionManager} */
  let manager

  beforeEach(async () => {
    global.ServerSettings = {}
    Database.sequelize = new Sequelize({ dialect: 'sqlite', storage: ':memory:', logging: false })
    Database.sequelize.uppercaseFirst = (str) => (str ? `${str[0].toUpperCase()}${str.substr(1)}` : '')
    await Database.buildModels()

    sinon.stub(Logger, 'debug')
    sinon.stub(Logger, 'error')
    sinon.stub(SocketAuthority, 'clientEmitter')

    manager = new PlaybackSessionManager()
  })

  afterEach(async () => {
    sinon.restore()
    await Database.sequelize.sync({ force: true })
  })

  it('uses the session duration instead of the duration sent in the sync payload', async () => {
    sinon.stub(Database.libraryItemModel, 'getExpandedById').resolves({ id: 'library-item-1', libraryId: 'library-1' })
    sinon.stub(Database.libraryModel, 'findByPk').resolves({
      librarySettings: {
        markAsFinishedTimeRemaining: 10,
        markAsFinishedPercentComplete: null
      }
    })

    const createUpdateMediaProgress = sinon.stub().resolves({ mediaProgress: null })
    const user = { createUpdateMediaProgressFromPayload: createUpdateMediaProgress }
    const session = {
      id: 'session-1',
      libraryItemId: 'library-item-1',
      episodeId: null,
      deviceDescription: 'test device',
      currentTime: 0,
      duration: 600,
      timeListening: 0,
      progress: 0,
      addListeningTime: sinon.stub(),
      lastSave: Date.now()
    }

    const synced = await manager.syncSession(user, session, { currentTime: 10, duration: 10, timeListened: 5 })

    expect(synced).to.be.true
    expect(createUpdateMediaProgress.calledOnce).to.be.true
    expect(createUpdateMediaProgress.firstCall.args[0].duration).to.equal(600)
  })
})
