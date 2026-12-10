package services

import java.net.{
  InetAddress,
  ServerSocket,
  SocketTimeoutException,
  UnknownHostException
}
import java.nio.charset.StandardCharsets

import org.scalatest.{FreeSpec, Matchers}
import play.api.libs.json.{JsNull, Json}

class OpenGraphTest extends FreeSpec with Matchers {
  private def ip(value: String): InetAddress = InetAddress.getByName(value)

  "Open Graph metadata" - {
    "extracts only metadata and does not return script" in {
      val body =
        """<html><head><title>Fallback</title>
          |<meta property="og:title" content="Title &amp; text">
          |<meta property="og:description" content="Description">
          |<meta property="og:site_name" content="Site"></head>
          |<body><script>localStorage.setItem('proxy-xss-test','executed')</script></body></html>""".stripMargin
      val data = OpenGraph.parse(
        body.getBytes(StandardCharsets.UTF_8),
        OpenGraph.validateUrl("https://www.example.com/page")
      )
      data should be(
        OpenGraphData(Some("Title & text"), Some("Description"), Some("Site"))
      )
      Json.stringify(Json.toJson(data)) should not include ("<script>")
    }

    "uses title and original hostname fallbacks" in {
      val body =
        "<title>Fallback &amp; title</title>".getBytes(StandardCharsets.UTF_8)
      val data =
        OpenGraph.parse(body, OpenGraph.validateUrl("https://www.example.com/"))
      data should be(
        OpenGraphData(Some("Fallback & title"), None, Some("example.com"))
      )
      (Json.toJson(data) \ "description").get should be(JsNull)
    }

    "omits site name for Guardian URLs" in {
      val data = OpenGraph.parse(
        """<meta property="og:site_name" content="Guardian">""".getBytes(
          StandardCharsets.UTF_8
        ),
        OpenGraph.validateUrl("https://www.theguardian.com/")
      )
      data.siteName should be(None)
      (Json.toJson(data) \ "siteName").get should be(JsNull)
    }
  }

  "Destination validation" - {
    "rejects malformed, non-http and credential-bearing URLs" in {
      Seq(
        "file:///etc/passwd",
        "ftp://example.com/",
        "http://user@example.com/",
        "http://"
      ).foreach { value =>
        intercept[OpenGraph.InvalidDestination](OpenGraph.validateUrl(value))
      }
      OpenGraph
        .validateUrl("https://example.com/path#fragment")
        .toString should be("https://example.com/path")
    }

    "rejects private and special-purpose IPs" in {
      Seq(
        "127.0.0.1",
        "10.1.2.3",
        "172.16.0.1",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "192.0.2.1",
        "224.0.0.1",
        "::1",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "2001:db8::1",
        "2002:0808:0808::1"
      ).foreach { value =>
        withClue(value) { OpenGraph.isPublic(ip(value)) should be(false) }
      }
      Seq("8.8.8.8", "1.1.1.1", "2606:4700:4700::1111").foreach { value =>
        withClue(value) { OpenGraph.isPublic(ip(value)) should be(true) }
      }
    }

    "rejects mixed DNS answers instead of connecting to any of them" in {
      intercept[UnknownHostException] {
        OpenGraph.checkedAddresses(
          "example.com",
          _ => Array(ip("8.8.8.8"), ip("127.0.0.1"))
        )
      }
    }

    "does not connect to a loopback destination" in {
      val server = new ServerSocket(0, 1, ip("127.0.0.1"))
      server.setSoTimeout(250)
      try {
        intercept[java.io.IOException](
          OpenGraph.fetch(s"http://127.0.0.1:${server.getLocalPort}/")
        )
        intercept[SocketTimeoutException](server.accept())
      } finally server.close()
    }
  }
}
