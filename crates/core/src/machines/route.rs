use std::fmt;

use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use tokio_tungstenite::tungstenite::http::Uri;
use tokio_tungstenite::tungstenite::http::uri::Authority;

use crate::transport::tls::Fingerprint;

const DEFAULT_PORT: u16 = 443;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Route {
    Cli {
        url: RouteUrl,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        fingerprint: Option<Fingerprint>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum RouteError {
    #[error("the text is not a machine code")]
    NotAUrl,
    #[error("the code does not start with wss://")]
    Scheme,
    #[error(
        "the code starts with ws://, so cornercase on the machine is older than 0.14.7: update it and show its code again"
    )]
    Unencrypted,
    #[error("the code has a user name or a password")]
    UserInfo,
    #[error("the code has no host")]
    NoHost,
    #[error("the code's port is not a number from 1 to 65535")]
    Port,
    #[error("the code's path is not /")]
    Path,
    #[error("the code has no pairing code")]
    NoCode,
    #[error("the code's pairing code is empty")]
    EmptyCode,
    #[error("the code has more than one pairing code")]
    CodeTwice,
    #[error("the code's pairing code has characters other than 0-9 and a-f")]
    CodeCharacters,
    #[error("the code has an empty also= address")]
    AlsoEmpty,
    #[error("an also= address of the code is not a host name or an IP address without brackets")]
    AlsoInvalid,
    #[error("the code's name is not percent-encoded UTF-8")]
    NameEncoding,
    #[error("the code has more than one name")]
    NameTwice,
    #[error("the code has no certificate fingerprint (fp=)")]
    NoFingerprint,
    #[error("the code has more than one fingerprint")]
    FingerprintTwice,
    #[error("the code's fingerprint is not 43 characters of base64url")]
    FingerprintInvalid,
}

impl Route {
    pub(crate) fn cli(address: Address, token: Option<Token>) -> Self {
        Self::Cli { url: RouteUrl { address, token }, fingerprint: None }
    }

    pub(crate) fn pinned(self, fingerprint: Option<Fingerprint>) -> Self {
        let Self::Cli { url, .. } = self;
        Self::Cli { url, fingerprint }
    }

    pub(crate) fn with_token(self, token: Option<Token>) -> Self {
        let Self::Cli { url, fingerprint } = self;
        Self::Cli { url: RouteUrl { address: url.address, token }, fingerprint }
    }

    pub fn address(&self) -> &Address {
        let Self::Cli { url, .. } = self;
        &url.address
    }

    pub fn fingerprint(&self) -> Option<&Fingerprint> {
        let Self::Cli { fingerprint, .. } = self;
        fingerprint.as_ref()
    }

    pub fn connection_url(&self) -> String {
        format!("{}cli", self.address().tls_url())
    }

    pub fn has_token(&self) -> bool {
        self.token().is_some()
    }

    pub(crate) fn token(&self) -> Option<&Token> {
        let Self::Cli { url, .. } = self;
        url.token.as_ref()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RouteUrl {
    pub(crate) address: Address,
    pub(crate) token: Option<Token>,
}

impl Serialize for RouteUrl {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.address.serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for RouteUrl {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        Ok(Self { address: Address::deserialize(deserializer)?, token: None })
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Address {
    pub host: String,
    pub port: u16,
}

impl Address {
    pub(crate) fn tls_url(&self) -> String {
        self.url("wss")
    }

    fn url(&self, scheme: &str) -> String {
        if self.host.contains(':') {
            format!("{scheme}://[{}]:{}/", self.host, self.port)
        } else {
            format!("{scheme}://{}:{}/", self.host, self.port)
        }
    }
}

impl fmt::Display for Address {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.url("ws"))
    }
}

impl Serialize for Address {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

impl<'de> Deserialize<'de> for Address {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let text = String::deserialize(deserializer)?;
        saved_address(&text).ok_or_else(|| D::Error::custom("a saved route is not a ws://host:port/ address"))
    }
}

pub(super) fn saved_address(text: &str) -> Option<Address> {
    let uri: Uri = text.parse().ok()?;
    address(&uri, "ws").ok().filter(|address| address.to_string() == text)
}

pub(super) fn address(uri: &Uri, scheme: &str) -> Result<Address, RouteError> {
    if !uri.scheme_str().is_some_and(|given| given.eq_ignore_ascii_case(scheme)) {
        return Err(RouteError::Scheme);
    }
    let authority = uri.authority().ok_or(RouteError::NotAUrl)?;
    if authority.as_str().contains('@') {
        return Err(RouteError::UserInfo);
    }
    let address = Address { host: host(authority)?, port: port(authority)? };
    path(uri)?;
    Ok(address)
}

fn host(authority: &Authority) -> Result<String, RouteError> {
    let host = authority.host().trim_start_matches('[').trim_end_matches(']');
    if host.is_empty() { Err(RouteError::NoHost) } else { Ok(host.to_owned()) }
}

fn port(authority: &Authority) -> Result<u16, RouteError> {
    let text = authority.as_str();
    let after_host = text.rsplit_once(']').map_or(text, |(_, rest)| rest);
    let Some((_, digits)) = after_host.rsplit_once(':') else {
        return Ok(DEFAULT_PORT);
    };
    let number = digits.bytes().all(|byte| byte.is_ascii_digit()).then(|| digits.parse::<u16>().ok()).flatten();
    number.filter(|port| *port != 0).ok_or(RouteError::Port)
}

fn path(uri: &Uri) -> Result<(), RouteError> {
    let full = uri.path_and_query().map_or("", |path_and_query| path_and_query.as_str());
    let path = full.split_once('?').map_or(full, |(path, _)| path);
    if path == "/" { Ok(()) } else { Err(RouteError::Path) }
}

pub(super) fn values<'a>(query: Option<&'a str>, key: &str) -> Vec<&'a str> {
    let pairs = query.unwrap_or_default().split('&');
    pairs.filter_map(|pair| value(pair, key)).collect()
}

fn value<'a>(pair: &'a str, key: &str) -> Option<&'a str> {
    match pair.split_once('=') {
        Some((name, value)) => (name == key).then_some(value),
        None => (pair == key).then_some(""),
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct Token(String);

impl Token {
    pub(crate) fn new(value: String) -> Self {
        Self(value)
    }

    pub(crate) fn as_str(&self) -> &str {
        &self.0
    }

    #[cfg(any(test, feature = "test-util"))]
    pub fn fake(value: &str) -> Self {
        Self(value.to_owned())
    }
}

impl fmt::Debug for Token {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Token").finish_non_exhaustive()
    }
}

#[cfg(test)]
mod tests;
