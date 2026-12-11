package services

import java.io.{ByteArrayInputStream, ByteArrayOutputStream, IOException}
import java.net.{InetAddress, URI}
import java.util.Locale

import org.apache.http.client.config.RequestConfig
import org.apache.http.client.methods.{CloseableHttpResponse, HttpGet}
import org.apache.http.conn.DnsResolver
import org.apache.http.impl.client.{CloseableHttpClient, HttpClients}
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
  private val maxRedirects = 5

  class InvalidDestination(message: String) extends IOException(message)

  private def couldBeIpAddress(host: String): Boolean =
    host.startsWith("[") || host.matches("[0-9.]+")

  private def validateIpLiteralIfPresent(host: String): Unit =
    if (couldBeIpAddress(host)) {
      PublicAddress.checked(host, InetAddress.getAllByName)
      ()
    }

  private def isRedirect(status: Int): Boolean =
    (status >= 301 && status <= 303) || status == 307 || status == 308

  private def isSuccess(status: Int): Boolean =
    status >= 200 && status < 300

  private def redirectDestination(
      response: CloseableHttpResponse,
      current: URI,
      redirects: Int
  ): URI = {
    val location = Option(response.getFirstHeader("Location"))
      .map(_.getValue)
      .getOrElse(throw new IOException("Redirect missing location"))
    if (redirects >= maxRedirects)
      throw new IOException("Too many redirects")
    try validateUrl(current.resolve(location).toString)
    catch {
      case _: IllegalArgumentException =>
        throw new IOException("Invalid redirect")
    }
  }

  private def parseResponse(
      response: CloseableHttpResponse,
      original: URI,
      deadline: Long
  ): OpenGraphData = {
    val entity = Option(response.getEntity)
      .getOrElse(throw new IOException("Empty upstream response"))
    val input = entity.getContent
    val output = new ByteArrayOutputStream()
    val buffer = new Array[Byte](8192)
    var count = input.read(buffer)
    while (count != -1) {
      if (System.nanoTime() >= deadline)
        throw new IOException("Upstream request timed out")
      output.write(buffer, 0, count)
      count = input.read(buffer)
    }
    parse(output.toByteArray, original)
  }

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
      uri.getHost == null || uri.getRawUserInfo != null
    ) throw new InvalidDestination("Invalid URL")
    uri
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

  def fetch(value: String): OpenGraphData =
    fetch(value, InetAddress.getAllByName)

  private[services] def fetch(
      value: String,
      resolveHost: String => Array[InetAddress]
  ): OpenGraphData = {
    val resolver = new DnsResolver {
      override def resolve(host: String): Array[InetAddress] =
        PublicAddress.checked(host, resolveHost)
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
    try fetchWithClient(value, client)
    finally client.close()
  }

  private[services] def fetchWithClient(
      value: String,
      client: CloseableHttpClient
  ): OpenGraphData = {
    val original = validateUrl(value)
    val deadline =
      System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(15)
    var current = original
    var redirects = 0
    while (true) {
      if (System.nanoTime() >= deadline)
        throw new IOException("Upstream request timed out")
      validateIpLiteralIfPresent(current.getHost)
      val response = client.execute(new HttpGet(current))
      try {
        val status = response.getStatusLine.getStatusCode
        if (isRedirect(status)) {
          current = redirectDestination(response, current, redirects)
          redirects += 1
        } else if (isSuccess(status)) {
          return parseResponse(response, original, deadline)
        } else throw new IOException(s"Upstream returned HTTP $status")
      } finally response.close()
    }
    throw new IOException("Unreachable")
  }
}
