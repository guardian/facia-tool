package services

import java.io.{ByteArrayInputStream, ByteArrayOutputStream, IOException}
import java.net.{Inet4Address, InetAddress, URI, UnknownHostException}
import java.util.Locale

import org.apache.http.client.config.RequestConfig
import org.apache.http.client.methods.HttpGet
import org.apache.http.conn.DnsResolver
import org.apache.http.impl.client.HttpClients
import org.jsoup.Jsoup
import play.api.libs.json.{Json, OWrites}

import scala.jdk.CollectionConverters._

case class OpenGraphData(
    title: Option[String],
    description: Option[String],
    siteName: Option[String]
)

object OpenGraphData {
  implicit val writes: OWrites[OpenGraphData] = OWrites { data =>
    Json.obj(
      "title" -> data.title,
      "description" -> data.description,
      "siteName" -> data.siteName
    )
  }
}

object OpenGraph {
  private val maxBytes = 2 * 1024 * 1024
  private val maxRedirects = 5

  class InvalidDestination(message: String) extends IOException(message)

  def validateUrl(value: String): URI = {
    val uri =
      try new URI(value.takeWhile(_ != '#'))
      catch {
        case _: java.net.URISyntaxException =>
          throw new InvalidDestination("Invalid URL")
      }
    val scheme = Option(uri.getScheme).map(_.toLowerCase(Locale.ROOT))
    if (
      !scheme.exists(s => s == "http" || s == "https") ||
      uri.getHost == null || uri.getRawUserInfo != null ||
      uri.getPort > 65535 || uri.getPort == 0
    ) throw new InvalidDestination("Invalid URL")
    uri
  }

  def isPublic(address: InetAddress): Boolean = {
    val bytes = address.getAddress.map(_ & 0xff)
    if (address.isInstanceOf[Inet4Address]) {
      val a = bytes(0)
      val b = bytes(1)
      val c = bytes(2)
      !(a == 0 || a == 10 || a == 127 || a >= 224 ||
        (a == 100 && b >= 64 && b <= 127) ||
        (a == 169 && b == 254) ||
        (a == 172 && b >= 16 && b <= 31) ||
        (a == 192 && b == 0 && (c == 0 || c == 2)) ||
        (a == 192 && b == 88 && c == 99) ||
        (a == 192 && b == 168) ||
        (a == 198 && (b == 18 || b == 19)) ||
        (a == 198 && b == 51 && c == 100) ||
        (a == 203 && b == 0 && c == 113))
    } else {
      // Only globally routed unicast; exclude special-purpose and 6to4 ranges.
      (bytes(0) & 0xe0) == 0x20 &&
      !(bytes(0) == 0x20 && bytes(1) == 0x01 &&
        ((bytes(2) & 0xfe) == 0 || (bytes(2) == 0x0d && bytes(3) == 0xb8))) &&
      !(bytes(0) == 0x20 && bytes(1) == 0x02) &&
      !(bytes(0) == 0x3f && bytes(1) == 0xff && (bytes(2) & 0xf0) == 0)
    }
  }

  def checkedAddresses(
      host: String,
      resolve: String => Array[InetAddress]
  ): Array[InetAddress] = {
    val addresses = resolve(host)
    if (addresses.isEmpty || !addresses.forall(isPublic))
      throw new UnknownHostException("Destination is not public")
    addresses
  }

  def parse(bytes: Array[Byte], url: URI): OpenGraphData = {
    val doc = Jsoup.parse(new ByteArrayInputStream(bytes), null, url.toString)
    val graph = doc
      .select("meta[property^=og:]")
      .asScala
      .map(tag =>
        tag.attr("property") -> Option(tag.attr("content")).filter(_.nonEmpty)
      )
      .toMap
    def field(name: String): Option[String] = graph.get(name).flatten
    val title =
      field("og:title").orElse(Option(doc.title().trim).filter(_.nonEmpty))
    val host = url.getHost.toLowerCase(Locale.ROOT)
    val isGuardian = host == "theguardian.com" || host == "www.theguardian.com"
    OpenGraphData(
      title,
      field("og:description"),
      if (isGuardian) None
      else field("og:site_name").orElse(Some(host.stripPrefix("www.")))
    )
  }

  def fetch(value: String): OpenGraphData = {
    val original = validateUrl(value)
    val deadline =
      System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(15)
    val resolver = new DnsResolver {
      override def resolve(host: String): Array[InetAddress] =
        checkedAddresses(host, InetAddress.getAllByName)
    }
    val config = RequestConfig
      .custom()
      .setConnectTimeout(5000)
      .setConnectionRequestTimeout(5000)
      .setSocketTimeout(5000)
      .setRedirectsEnabled(false)
      .build()
    val client = HttpClients
      .custom()
      .setDnsResolver(resolver)
      .setDefaultRequestConfig(config)
      .disableRedirectHandling()
      .disableAutomaticRetries()
      .disableCookieManagement()
      .build()
    try {
      var current = original
      var redirects = 0
      while (true) {
        if (System.nanoTime() >= deadline)
          throw new IOException("Upstream request timed out")
        val response = client.execute(new HttpGet(current))
        try {
          val status = response.getStatusLine.getStatusCode
          if (Set(301, 302, 303, 307, 308).contains(status)) {
            val location = Option(response.getFirstHeader("Location"))
              .map(_.getValue)
              .getOrElse(throw new IOException("Redirect missing location"))
            if (redirects >= maxRedirects)
              throw new IOException("Too many redirects")
            current =
              try validateUrl(current.resolve(location).toString)
              catch {
                case _: IllegalArgumentException =>
                  throw new IOException("Invalid redirect")
              }
            redirects += 1
          } else if (status >= 200 && status < 300) {
            val entity = Option(response.getEntity)
              .getOrElse(throw new IOException("Empty upstream response"))
            if (entity.getContentLength > maxBytes)
              throw new IOException("Upstream response too large")
            val input = entity.getContent
            val output = new ByteArrayOutputStream()
            val buffer = new Array[Byte](8192)
            var count = input.read(buffer)
            while (count != -1) {
              if (System.nanoTime() >= deadline)
                throw new IOException("Upstream request timed out")
              if (output.size() + count > maxBytes)
                throw new IOException("Upstream response too large")
              output.write(buffer, 0, count)
              count = input.read(buffer)
            }
            return parse(output.toByteArray, original)
          } else throw new IOException(s"Upstream returned HTTP $status")
        } finally response.close()
      }
      throw new IOException("Unreachable")
    } finally client.close()
  }
}
