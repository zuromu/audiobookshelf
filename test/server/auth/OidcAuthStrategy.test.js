const { expect } = require('chai')
const sinon = require('sinon')
const axios = require('axios')

// Load Database first so Auth resolves OidcAuthStrategy before the circular require completes.
require('../../../server/Database')
const OidcAuthStrategy = require('../../../server/auth/OidcAuthStrategy')
const Logger = require('../../../server/Logger')

describe('OidcAuthStrategy - isValidWebCallbackUrl', () => {
  /** @type {OidcAuthStrategy} */
  let strategy

  beforeEach(() => {
    global.RouterBasePath = ''
    strategy = new OidcAuthStrategy()
    sinon.stub(Logger, 'warn')
    sinon.stub(Logger, 'error')
  })

  afterEach(() => {
    sinon.restore()
  })

  function mockReq({ secure = false, host = 'books.example.com', xForwardedProto = null } = {}) {
    return {
      secure,
      get(header) {
        if (header === 'host') return host
        if (header === 'x-forwarded-proto') return xForwardedProto
        return null
      }
    }
  }

  it('accepts a same-origin relative path when router base path is empty', () => {
    expect(strategy.isValidWebCallbackUrl('/library', mockReq())).to.equal(true)
  })

  it('accepts a same-origin absolute https URL', () => {
    const req = mockReq({ secure: true })
    expect(strategy.isValidWebCallbackUrl('https://books.example.com/library', req)).to.equal(true)
  })

  it('rejects protocol-relative URLs', () => {
    expect(strategy.isValidWebCallbackUrl('//evil.example/capture', mockReq())).to.equal(false)
  })

  it('rejects backslash-prefixed URLs', () => {
    expect(strategy.isValidWebCallbackUrl('/\\evil.example/capture', mockReq())).to.equal(false)
  })

  it('rejects absolute external URLs', () => {
    expect(strategy.isValidWebCallbackUrl('http://evil.example/capture', mockReq())).to.equal(false)
  })

  it('rejects encoded protocol-relative path segments', () => {
    expect(strategy.isValidWebCallbackUrl('/%2F%2Fevil.example/capture', mockReq())).to.equal(false)
  })

  it('rejects same-origin URLs outside router base path', () => {
    global.RouterBasePath = '/audiobookshelf'
    expect(strategy.isValidWebCallbackUrl('/login', mockReq())).to.equal(false)
    expect(strategy.isValidWebCallbackUrl('/audiobookshelf/login', mockReq())).to.equal(true)
  })

  it('rejects empty and malformed callback URLs', () => {
    expect(strategy.isValidWebCallbackUrl('', mockReq())).to.equal(false)
    expect(strategy.isValidWebCallbackUrl(null, mockReq())).to.equal(false)
    expect(strategy.isValidWebCallbackUrl('not a url', mockReq())).to.equal(false)
  })

  it('uses x-forwarded-proto when determining same-origin https URLs', () => {
    const req = mockReq({ xForwardedProto: 'https' })
    expect(strategy.isValidWebCallbackUrl('https://books.example.com/login', req)).to.equal(true)
    expect(strategy.isValidWebCallbackUrl('http://books.example.com/login', req)).to.equal(false)
  })
})

describe('OidcAuthStrategy - openIdAuthSession', () => {
  /** @type {OidcAuthStrategy} */
  let strategy

  beforeEach(() => {
    global.RouterBasePath = ''
    strategy = new OidcAuthStrategy()
  })

  it('configures a 10 minute TTL with autopurge so abandoned mobile logins are cleaned up', () => {
    expect(strategy.openIdAuthSession.ttl).to.equal(10 * 60 * 1000)
    expect(strategy.openIdAuthSession.ttlAutopurge).to.equal(true)
  })

  it('still supports the same set/has/get/delete usage as a plain Map', () => {
    strategy.openIdAuthSession.set('some-state', { mobile_redirect_uri: 'myapp://callback' })
    expect(strategy.openIdAuthSession.has('some-state')).to.equal(true)
    expect(strategy.openIdAuthSession.get('some-state')).to.deep.equal({ mobile_redirect_uri: 'myapp://callback' })
    strategy.openIdAuthSession.delete('some-state')
    expect(strategy.openIdAuthSession.has('some-state')).to.equal(false)
  })
})

describe('OidcAuthStrategy - IdP signing certificate check', () => {
  /** @type {OidcAuthStrategy} */
  let strategy
  const jwksUrl = 'https://idp.example.com/application/o/audiobookshelf/jwks/'

  // Self-signed test certificates, valid 2020-01-01 to 2021-01-01 and to 2120-01-01 (DER, base64 like JWKS x5c)
  const expiredX5c =
    'MIIC7DCCAdSgAwIBAgIUNy8VsQyHHcHPpVn4iIoOuzqLEzgwDQYJKoZIhvcNAQELBQAwFjEUMBIGA1UEAwwLZXhwaXJlZC1pZHAwHhcNMjAwMTAxMDAwMDAwWhcNMjEwMTAxMDAwMDAwWjAWMRQwEgYDVQQDDAtleHBpcmVkLWlkcDCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAKgL4yX58I4NxBmszNt78kZ6KCgBWdMJOnpfcW6uXvEOae+zlxIJAmWTmZZel3xjt633fLqxmSF6A3FMF22aMcijYmtDd4z4HytW23kcjkUm2SKTeBx+Wth6j4mgaPsGe+ujCZOdFFyntHXBBAzleHpwkqM32anGYKIVGkHqurHdV4FM2HcMoWO+q2W5567Bny8DyIW7nJhWBWZqINApG/ZoCMDeu+7KlvFK02AB3Jkklh0jiOR7CUccpqCl2NEyX+ShDSymx00uv5u7w0ZnjfgHIkCZPbt8lC2/diacdaz07yhrP0WfzRZjV/05368aV5Y7UXBT5jTUyFC/cNRFAKECAwEAAaMyMDAwHQYDVR0OBBYEFP7G0PJ2C+bld19oiP5ZdGjh1AA2MA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAHTHj7WFfF6DAnKXLlUcBMwzSh3bUJDsWAJqPca96LM4j+CinyMtnpT49mlNJisdZTRbrkq3kXe5MsnDVpk3R2tQCJezG2ddWMNgcty/Tk1W+xbAy/cX187Vq+MPU+615pK2oRAkbN6ESCywSnNbF8P1DVttmn7ZeX2DyJ55vr4zF8SxhJ+U5LAEMxUNhMN4E3mYQ9L30SGcIos16GHE71KNT9RTB+buKjKoXDqX85jJIDzdmul039mlPqW3Vsi6TJDXl9BJPeHsJoKQkeZ1FZG6NcNSJ3rNFBMv5vzoQnc7FWO2vsLLhdZgIB8eBbYZwk16+LU0+4+4s4UV+FRYEdw='
  const validX5c =
    'MIIC6jCCAdKgAwIBAgIUPXHWWndaF+wt22stBEF7QymOP44wDQYJKoZIhvcNAQELBQAwFDESMBAGA1UEAwwJdmFsaWQtaWRwMCAXDTIwMDEwMTAwMDAwMFoYDzIxMjAwMTAxMDAwMDAwWjAUMRIwEAYDVQQDDAl2YWxpZC1pZHAwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDc8COKB6ujEu8WbmI41VPEmEdHkh21bgIS1qGnEWCTYQ/ZHTStx0omtyp39RVfhOzr7C42Ixc7G2tzBp/c8Q58HKlIk5Vlj3ec9D5ndyVWfRTGsZUX1uyQk0CuXD4QMGO1XOgGixPbreon1BMDFmRriAnAZe0Y6Q5m7dQGDvKMNsFyDGGYYH667kXUPwzWveFEEVJuwVOycuDM8kHhidlY/7uMO72BXiBXTmQ1bsL8jMfCUb8TO2hiYkVmsuRE8a+VmkaA/b2sCOhoQiU7Y9GtuEFCpm/03Ed6vnBj4yvQEZ9ufDAhe5nplsng1uyBwR9kNClA+L5HqWhZUjINJU29AgMBAAGjMjAwMB0GA1UdDgQWBBTBDCQHgrOFylmHvXwKsCSIbMX+bDAPBgNVHRMBAf8EBTADAQH/MA0GCSqGSIb3DQEBCwUAA4IBAQC6r1q/MlKrtZRkU9iYQrQQBor8WPYX1tLcdcV8lEDM64EFokwZUc4+daWddwGrA05YBZHgyiGRr4tCXLPrYYtvCYi6a2jrOZjIlWaye5q+iPHaCsn4tFi48IL+/Bvm4vNiy/lJHFpOPzfNPhgCJPXd0g9cgZYjMSrdkrKqy1LM1oYzxSC7YiQvlSjUih02S/q8uHTb/I6vkfWcMBgEfmf3GfHU3yVxCJiVdew/2YFVuipg3B89S0ILKKIx/P85M6bWZ1N98wqEmGlelBhTaEE7ajcykVYtk1gaAWXzbRfE6jCpjLu8WOKmUO+vsxbwBdGJUD+ezbW+2JINtwHgKaIp'

  function mockReq() {
    return {
      query: {},
      session: {},
      secure: false,
      get(header) {
        return header === 'host' ? 'books.example.com' : null
      }
    }
  }

  beforeEach(() => {
    global.RouterBasePath = ''
    global.ServerSettings = { authOpenIDJwksURL: jwksUrl }
    strategy = new OidcAuthStrategy()
    sinon.stub(Logger, 'warn')
    sinon.stub(Logger, 'error')
    sinon.stub(strategy, 'getClient').returns({ authorizationUrl: sinon.stub().returns('https://idp.example.com/authorize') })
    sinon.stub(strategy, 'getStrategy').returns({ _key: 'openid-session-key', _params: {} })
  })

  afterEach(() => {
    sinon.restore()
    delete global.ServerSettings
  })

  it('reports an expired IdP signing certificate instead of redirecting to the provider', async () => {
    sinon.stub(axios, 'get').resolves({ data: { keys: [{ x5c: [expiredX5c] }] } })

    const result = await strategy.getAuthorizationUrl(mockReq())

    expect(result.status).to.equal(500)
    expect(result.error).to.contain("Your identity provider's signing certificate is invalid or expired")
    expect(result.authorizationUrl).to.be.undefined
  })

  it('allows login when at least one published certificate is still valid', async () => {
    sinon.stub(axios, 'get').resolves({ data: { keys: [{ x5c: [expiredX5c] }, { x5c: [validX5c] }] } })

    const result = await strategy.getAuthorizationUrl(mockReq())

    expect(result.authorizationUrl).to.equal('https://idp.example.com/authorize')
  })

  it('does not block login when the JWKS publishes no certificates to check', async () => {
    sinon.stub(axios, 'get').resolves({ data: { keys: [{ kty: 'RSA', n: 'abc', e: 'AQAB' }] } })

    const result = await strategy.getAuthorizationUrl(mockReq())

    expect(result.authorizationUrl).to.equal('https://idp.example.com/authorize')
  })
})
