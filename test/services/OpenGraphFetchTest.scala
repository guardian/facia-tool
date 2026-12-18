package services

import java.io.ByteArrayInputStream
import java.net.{
  InetAddress,
  InetSocketAddress,
  ServerSocket,
  SocketTimeoutException,
  UnknownHostException
}
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicInteger

import com.sun.net.httpserver.{HttpHandler, HttpServer}
import org.apache.http.conn.DnsResolver
import org.apache.http.client.methods.{CloseableHttpResponse, HttpUriRequest}
import org.apache.http.entity.InputStreamEntity
import org.apache.http.impl.client.{CloseableHttpClient, HttpClients}
import org.apache.http.message.{BasicHeader, BasicStatusLine}
import org.apache.http.HttpVersion
import org.mockito.ArgumentMatchers.any
import org.mockito.Mockito.{times, verify, when}
import org.scalatest.{FreeSpec, Matchers}
import org.scalatestplus.mockito.MockitoSugar

class OpenGraphFetchTest extends FreeSpec with Matchers with MockitoSugar {
  "Open Graph fetch" - {
    "accepts pages larger than 2 MiB" in {
      val client = mock[CloseableHttpClient]
      val response = mock[CloseableHttpResponse]
      val body = "<title>Large page</title>" + (" " * (2 * 1024 * 1024))
      when(client.execute(any[HttpUriRequest])).thenReturn(response)
      when(response.getStatusLine)
        .thenReturn(new BasicStatusLine(HttpVersion.HTTP_1_1, 200, "OK"))
      when(response.getEntity).thenReturn(
        new InputStreamEntity(
          new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8))
        )
      )

      OpenGraph
        .fetchWithClient("https://example.com/page", client)
        .title should be(
        Some("Large page")
      )
    }

    "rejects a redirect to a private address before connecting" in {
      val client = mock[CloseableHttpClient]
      val response = mock[CloseableHttpResponse]
      when(client.execute(any[HttpUriRequest])).thenReturn(response)
      when(response.getStatusLine).thenReturn(
        new BasicStatusLine(HttpVersion.HTTP_1_1, 302, "Found")
      )
      when(response.getFirstHeader("Location"))
        .thenReturn(new BasicHeader("Location", "http://127.0.0.1/"))

      intercept[java.io.IOException] {
        OpenGraph.fetchWithClient("https://example.com/", client)
      }
      verify(client, times(1)).execute(any[HttpUriRequest])
      verify(response).close()
    }

    "follows a public redirect and keeps the original hostname fallback" in {
      val client = mock[CloseableHttpClient]
      val redirect = mock[CloseableHttpResponse]
      val response = mock[CloseableHttpResponse]
      when(client.execute(any[HttpUriRequest])).thenReturn(redirect, response)
      when(redirect.getStatusLine)
        .thenReturn(new BasicStatusLine(HttpVersion.HTTP_1_1, 302, "Found"))
      when(redirect.getFirstHeader("Location"))
        .thenReturn(new BasicHeader("Location", "https://other.example/page"))
      when(response.getStatusLine)
        .thenReturn(new BasicStatusLine(HttpVersion.HTTP_1_1, 200, "OK"))
      when(response.getEntity).thenReturn(
        new InputStreamEntity(
          new ByteArrayInputStream(
            "<title>Redirected page</title>".getBytes(StandardCharsets.UTF_8)
          )
        )
      )

      OpenGraph.fetchWithClient("https://example.com/", client) should be(
        OpenGraphData(Some("Redirected page"), None, Some("example.com"))
      )
      verify(client, times(2)).execute(any[HttpUriRequest])
    }

    "rejects a redirect without a location and closes the response" in {
      val client = mock[CloseableHttpClient]
      val response = mock[CloseableHttpResponse]
      when(client.execute(any[HttpUriRequest])).thenReturn(response)
      when(response.getStatusLine)
        .thenReturn(new BasicStatusLine(HttpVersion.HTTP_1_1, 302, "Found"))

      val error = intercept[java.io.IOException] {
        OpenGraph.fetchWithClient("https://example.com/", client)
      }
      error.getMessage should be("Redirect missing location")
      verify(response).close()
    }

    "stops after the redirect limit" in {
      val client = mock[CloseableHttpClient]
      val response = mock[CloseableHttpResponse]
      when(client.execute(any[HttpUriRequest])).thenReturn(response)
      when(response.getStatusLine)
        .thenReturn(new BasicStatusLine(HttpVersion.HTTP_1_1, 302, "Found"))
      when(response.getFirstHeader("Location"))
        .thenReturn(new BasicHeader("Location", "/next"))

      val error = intercept[java.io.IOException] {
        OpenGraph.fetchWithClient("https://example.com/", client)
      }
      error.getMessage should be("Too many redirects")
      verify(client, times(6)).execute(any[HttpUriRequest])
      verify(response, times(6)).close()
    }

    "does not connect to a loopback destination" in {
      val server = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
      server.setSoTimeout(250)
      try {
        intercept[java.io.IOException] {
          OpenGraph.fetch(s"http://127.0.0.1:${server.getLocalPort}/")
        }
        intercept[SocketTimeoutException](server.accept())
      } finally server.close()
    }

    "does not connect when DNS resolves a hostname to a private address" in {
      val loopback = InetAddress.getByName("127.0.0.1")
      val server = new ServerSocket(0, 1, loopback)
      server.setSoTimeout(250)
      var resolutions = 0
      try {
        intercept[java.io.IOException] {
          OpenGraph.fetch(
            s"http://example.test:${server.getLocalPort}/",
            _ => {
              resolutions += 1
              Array(loopback)
            }
          )
        }
        resolutions should be > 0
        intercept[SocketTimeoutException](server.accept())
      } finally server.close()
    }

    "blocks a hostname resolving to a reachable private page" in {
      val loopback = InetAddress.getByName("127.0.0.1")
      val server = HttpServer.create(new InetSocketAddress(loopback, 0), 0)
      val requests = new AtomicInteger(0)
      val body =
        "<title>Private test page</title>".getBytes(StandardCharsets.UTF_8)
      server.createContext(
        "/",
        new HttpHandler {
          override def handle(
              exchange: com.sun.net.httpserver.HttpExchange
          ): Unit = {
            requests.incrementAndGet()
            exchange.sendResponseHeaders(200, body.length.toLong)
            val output = exchange.getResponseBody
            try output.write(body)
            finally output.close()
          }
        }
      )
      server.start()
      val url = s"http://example.test:${server.getAddress.getPort}/"
      val resolver = new DnsResolver {
        override def resolve(host: String): Array[InetAddress] = Array(loopback)
      }
      val unrestrictedClient = HttpClients
        .custom()
        .setDnsResolver(resolver)
        .disableRedirectHandling()
        .build()
      try {
        val result = OpenGraph.fetchWithClient(url, unrestrictedClient)
        result.title should be(Some("Private test page"))
        requests.get() should be(1)

        intercept[UnknownHostException] {
          OpenGraph.fetch(url, _ => Array(loopback))
        }
        requests.get() should be(1)
      } finally {
        unrestrictedClient.close()
        server.stop(0)
      }
    }
  }
}
