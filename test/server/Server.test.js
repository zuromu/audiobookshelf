const { expect } = require('chai')
const sinon = require('sinon')

const Database = require('../../server/Database')
const SocketAuthority = require('../../server/SocketAuthority')
const Watcher = require('../../server/Watcher')
const Server = require('../../server/Server')

describe('Server shutdown', () => {
  afterEach(() => {
    sinon.restore()
  })

  it('registers SIGTERM and shuts down on it like SIGINT', async () => {
    const server = Object.create(Server.prototype)
    server.stop = sinon.stub().resolves()
    const onStub = sinon.stub(process, 'on')
    const exitStub = sinon.stub(process, 'exit')

    server.initProcessEventListeners()

    const handlers = new Map(onStub.getCalls().map((call) => [call.args[0], call.args[1]]))
    expect(handlers.has('SIGINT')).to.be.true
    expect(handlers.has('SIGTERM')).to.be.true

    await handlers.get('SIGTERM')()
    expect(server.stop.calledOnce).to.be.true
    expect(exitStub.calledOnceWith(0)).to.be.true
  })

  it('closes the database when the server stops', async () => {
    const server = Object.create(Server.prototype)
    server.server = { close: (callback) => callback() }
    sinon.stub(Watcher, 'close')
    sinon.stub(SocketAuthority, 'close').resolves()
    sinon.stub(Database, 'disconnect').resolves()

    await server.stop()

    expect(Database.disconnect.calledOnce).to.be.true
  })
})
