const { expect } = require('chai')
const sinon = require('sinon')
const fs = require('fs')
const os = require('os')
const Path = require('path')
const sqlite3 = require('sqlite3')

const Database = require('../../../server/Database')

describe('BackupManager', () => {
  let tmpDir
  let BackupManager
  let backupManager
  let db
  let backupJob

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(Path.join(os.tmpdir(), 'abs-backup-'))
    global.MetadataPath = tmpDir
    global.ConfigPath = tmpDir
    Database.dbPath = Path.join(tmpDir, 'absdatabase.sqlite')

    backupJob = {
      step: sinon.spy(),
      finish: sinon.spy(),
      completed: true,
      failed: false
    }
    db = {
      backup: sinon.stub().returns(backupJob),
      close: sinon.spy()
    }
    sinon.stub(sqlite3, 'Database').returns(db)

    delete require.cache[require.resolve('../../../server/managers/BackupManager')]
    BackupManager = require('../../../server/managers/BackupManager')
    backupManager = new BackupManager()
  })

  afterEach(() => {
    sinon.restore()
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('closes the sqlite handle after a successful backup', async () => {
    const backupPath = await backupManager.backupSqliteDb({ id: 'ok' })

    expect(backupPath).to.equal(Path.join(tmpDir, 'absdatabase.ok.sqlite'))
    expect(db.close.calledOnce).to.be.true
  })

  it('closes the sqlite handle when the backup fails', async () => {
    backupJob.completed = false
    backupJob.failed = true
    backupJob.message = 'disk full'

    let error = null
    try {
      await backupManager.backupSqliteDb({ id: 'failed' })
    } catch (caught) {
      error = caught
    }

    expect(error).to.equal('disk full')
    expect(db.close.calledOnce).to.be.true
  })
})
